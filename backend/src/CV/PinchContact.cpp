#include "PinchContact.hpp"
#include "Constants.hpp"
#include <algorithm>
#include <array>
#include <cmath>
#include <memory>
#include <opencv2/imgproc.hpp>

namespace makeshift::vision {
namespace {
constexpr PinchContactSettings settings{};
struct Candidate {
    int side = 0, front = 0, rows = 0;
    double floor = 0;
    cv::Point touch, opening;
    bool direct = false;
    std::array<cv::Point, settings.projectionRows> fit{};
    std::shared_ptr<const std::vector<int>> outline;
};
std::optional<double> projection(const Candidate &c, int tipY) {
    if (c.rows < 2)
        return std::nullopt;
    double meanX = 0, meanY = 0;
    for (int i = 0; i < c.rows; ++i) {
        meanX += c.fit[i].x;
        meanY += c.fit[i].y;
    }
    meanX /= c.rows;
    meanY /= c.rows;
    double covariance = 0, variance = 0;
    for (int i = 0; i < c.rows; ++i) {
        covariance += (c.fit[i].x - meanX) * (c.fit[i].y - meanY);
        variance += (c.fit[i].y - meanY) * (c.fit[i].y - meanY);
    }
    if (variance == 0)
        return std::nullopt;
    return meanX + covariance / variance * (tipY - meanY);
}
bool nearer(const Candidate &a, const Candidate &b) {
    if (a.opening.y != b.opening.y)
        return a.opening.y > b.opening.y;
    if (a.touch.y != b.touch.y)
        return a.touch.y > b.touch.y;
    if (a.rows != b.rows)
        return a.rows > b.rows;
    if (a.floor != b.floor)
        return a.floor > b.floor;
    return a.opening.x < b.opening.x;
}
} // namespace

std::optional<bool> pinchContact(const ShadowMeasurements &d, const std::vector<uint8_t> &mask,
                                 const Fingertip &tip, const ContactGeometry &geometry,
                                 PinchContactDiagnostics *diagnostics) {
    if (diagnostics) {
        diagnostics->attempts.clear();
        diagnostics->searchTop = std::max(0, tip.y - settings.searchBack);
    }
    if (!geometry.complete || geometry.unavailable || geometry.arc.empty() || tip.width <= 0)
        return std::nullopt;
    const int top = std::max(0, tip.y - settings.searchBack);
    const int radius = std::max(2 * tip.width + 3, settings.searchBack + 1);
    const cv::Rect roi = cv::Rect(tip.x - radius, top, 2 * radius + 1, tip.y + radius - top + 1) &
                         cv::Rect(0, 0, d.width, d.height);
    if (roi.empty())
        return std::nullopt;
    const auto target = std::minmax_element(geometry.arc.begin(), geometry.arc.end(),
                                            [](auto a, auto b) { return a.x < b.x; });
    const int targetLeft = target.first->x, targetRight = target.second->x;
    std::vector<std::pair<int, int>> edges(d.height, {-1, -1});
    for (int y = top; y <= tip.y; ++y) {
        int seed = -1;
        for (int offset = 0; offset <= tip.width && seed < 0; ++offset)
            for (int x : {tip.x - offset, tip.x + offset})
                if (x >= 0 && x < d.width && mask[y * d.width + x]) {
                    seed = x;
                    break;
                }
        if (seed < 0)
            continue;
        int left = seed, right = seed;
        while (left > 0 && mask[y * d.width + left - 1])
            --left;
        while (right + 1 < d.width && mask[y * d.width + right + 1])
            ++right;
        edges[y] = {left, right};
    }
    const auto gap = [&](cv::Point p, int side) -> std::optional<int> {
        if (p.y > tip.y) {
            const int offset = side * (p.x - tip.x);
            return offset >= 0 ? std::optional<int>{offset} : std::nullopt;
        }
        const auto [left, right] = edges[p.y];
        if (left < 0 || (side < 0 ? p.x >= left : p.x <= right))
            return std::nullopt;
        const int edge = side < 0 ? left : right;
        for (int x = std::min(edge, p.x) + 1; x < std::max(edge, p.x); ++x)
            if (mask[p.y * d.width + x])
                return std::nullopt;
        return std::abs(p.x - edge);
    };
    const auto available = [&](cv::Point p) {
        if (p.x <= 0 || p.y <= 0 || p.x >= d.width - 1 || p.y >= d.height - 1)
            return false;
        for (int dy = -1; dy <= 1; ++dy)
            for (int dx = -1; dx <= 1; ++dx) {
                const int i = (p.y + dy) * d.width + p.x + dx;
                if (!mask[i] && (!d.valid[i] || !std::isfinite(d.score[i])))
                    return false;
            }
        return true;
    };
    bool unavailable = false;
    std::vector<Candidate> candidates;
    for (double floor : {constants::cyanFloor, constants::greenFloor, constants::darkFloor}) {
        cv::Mat band(roi.size(), CV_8UC1, cv::Scalar(0));
        for (int y = 0; y < roi.height; ++y)
            for (int x = 0; x < roi.width; ++x) {
                const int i = (roi.y + y) * d.width + roi.x + x;
                if (!mask[i] && d.valid[i] && std::isfinite(d.score[i]) && d.score[i] > floor)
                    band.at<uint8_t>(y, x) = 255;
            }
        cv::Mat labels;
        const int count = cv::connectedComponents(band, labels, 8, CV_32S);
        std::vector<int> front(count, -1);
        for (int y = 0; y < roi.height; ++y)
            for (int x = 0; x < roi.width; ++x)
                if (const int label = labels.at<int>(y, x); label > 0)
                    front[label] = std::max(front[label], y + roi.y);
        std::vector<std::vector<cv::Point>> contours;
        cv::findContours(band, contours, cv::RETR_LIST, cv::CHAIN_APPROX_NONE);
        for (const auto &contour : contours) {
            if (contour.empty())
                continue;
            auto key = std::make_shared<std::vector<int>>();
            key->reserve(contour.size());
            for (auto p : contour)
                key->push_back((p.y + roi.y) * d.width + p.x + roi.x);
            std::sort(key->begin(), key->end());
            for (int side : {-1, 1}) {
                std::optional<Candidate> first;
                for (size_t start = 0; start < contour.size(); ++start) {
                    const auto touch = contour[start] + roi.tl();
                    if (touch.y < top || touch.y > tip.y + 1)
                        continue;
                    const auto touchGap = gap(touch, side);
                    if (!touchGap)
                        continue;
                    const bool touching =
                        touch.y <= tip.y
                            ? *touchGap <= settings.pinchGap
                            : std::any_of(geometry.arc.begin(), geometry.arc.end(), [&](auto p) {
                                  return std::hypot(double(p.x - touch.x), double(p.y - touch.y)) <=
                                         settings.pinchGap;
                              });
                    if (!touching)
                        continue;
                    for (int direction : {-1, 1}) {
                        auto previous = touch;
                        auto previousGap = touchGap;
                        int flatSteps = 0;
                        for (size_t step = 1; step < contour.size(); ++step) {
                            const auto index =
                                size_t((int(start) + int(contour.size()) + direction * int(step)) %
                                       int(contour.size()));
                            const auto p = contour[index] + roi.tl();
                            if (p.y < top || p.y > tip.y + settings.maximumForward)
                                break;
                            if (!available(previous) || !available(p)) {
                                unavailable = true;
                                break;
                            }
                            const auto separation = gap(p, side);
                            if (!separation)
                                break;
                            const bool opening = p.y <= tip.y && previous.y <= tip.y &&
                                                 p.y == previous.y - 1 &&
                                                 *separation > *previousGap;
                            if (p.y > tip.y && p.y == previous.y && *separation > *previousGap)
                                ++flatSteps;
                            else
                                flatSteps = 0;
                            if (opening || flatSteps >= settings.flatOpeningSteps) {
                                Candidate c;
                                c.side = side;
                                c.floor = floor;
                                c.touch = touch;
                                c.opening = previous;
                                c.front = front[labels.at<int>(contour.front())];
                                c.outline = key;
                                c.direct =
                                    !opening || c.opening.y >= tip.y - settings.directOpeningRows;
                                c.fit[0] = previous;
                                c.fit[1] = p;
                                c.rows = 2;
                                // Fit up to four distinct rows of the outward section.
                                // Equal-row travel refines that row's outermost point.
                                auto last = p;
                                int lastGap = *separation;
                                if (opening)
                                    for (size_t extra = step + 1; extra < contour.size(); ++extra) {
                                        const auto next = size_t((int(start) + int(contour.size()) +
                                                                  direction * int(extra)) %
                                                                 int(contour.size()));
                                        const auto q = contour[next] + roi.tl();
                                        if (q.y < top || q.y > last.y || !available(q))
                                            break;
                                        const auto qGap = gap(q, side);
                                        if (!qGap || *qGap < lastGap)
                                            break;
                                        if (q.y != last.y) {
                                            if (c.rows >= settings.projectionRows)
                                                break;
                                            c.fit[c.rows++] = q;
                                        } else if (side * (q.x - c.fit[c.rows - 1].x) > 0)
                                            c.fit[c.rows - 1] = q;
                                        last = q;
                                        lastGap = *qGap;
                                    }
                                if (!first || nearer(c, *first))
                                    first = std::move(c);
                                break;
                            }
                            previous = p;
                            previousGap = separation;
                        }
                    }
                }
                if (first)
                    candidates.push_back(std::move(*first));
            }
        }
    }
    std::stable_sort(candidates.begin(), candidates.end(), nearer);
    for (int side : {-1, 1}) {
        std::vector<std::shared_ptr<const std::vector<int>>> tried;
        for (const auto &c : candidates) {
            if (c.side != side || std::any_of(tried.begin(), tried.end(),
                                              [&](const auto &key) { return *key == *c.outline; }))
                continue;
            if (int(tried.size()) >= settings.candidatesPerSide)
                break;
            tried.push_back(c.outline);
            PinchAttempt attempt{
                side, c.floor, {c.touch.x, c.touch.y}, {c.opening.x, c.opening.y}, c.direct, {}};
            if (c.front > tip.y + settings.maximumForward)
                attempt.decision = PinchDecision::ForwardShadow;
            else if (c.direct)
                attempt.decision = PinchDecision::Accepted;
            else {
                attempt.projectedX = projection(c, tip.y);
                if (attempt.projectedX && *attempt.projectedX >= targetLeft &&
                    *attempt.projectedX <= targetRight)
                    attempt.decision = PinchDecision::Accepted;
            }
            if (diagnostics)
                diagnostics->attempts.push_back(attempt);
            if (attempt.decision == PinchDecision::Accepted)
                return true;
        }
    }
    return unavailable ? std::nullopt : std::optional<bool>{false};
}
} // namespace makeshift::vision
