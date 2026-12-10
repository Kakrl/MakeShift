#include "PinchContact.hpp"
#include "Constants.hpp"
#include <algorithm>
#include <array>
#include <cmath>
#include <opencv2/imgproc.hpp>

namespace makeshift::vision {
namespace {
constexpr PinchContactSettings settings{};
struct Candidate {
    int rows = 0;
    cv::Point opening;
    bool direct = false;
    std::array<cv::Point, settings.projectionRows> fit{};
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
    if (a.rows != b.rows)
        return a.rows > b.rows;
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
    const auto trace = [&](const std::vector<cv::Point> &contour, int start, int direction,
                           int side) -> std::optional<Candidate> {
        const int size = int(contour.size());
        const auto pointAt = [&](int step) {
            return contour[(start + size + direction * step) % size] + roi.tl();
        };
        auto previous = pointAt(0);
        auto previousGap = gap(previous, side);
        const int limit = std::min(size - 1, settings.maximumTraceSteps);
        int flatSteps = 0;
        for (int step = 1; step <= limit; ++step) {
            const auto p = pointAt(step);
            if (p.y > tip.y + settings.maximumForward)
                break;
            if (!available(previous) || !available(p)) {
                unavailable = true;
                break;
            }
            const auto separation = gap(p, side);
            if (!separation)
                break;
            const bool opening =
                p.y <= tip.y && p.y == previous.y - 1 && *separation > *previousGap;
            flatSteps =
                p.y > tip.y && p.y == previous.y && *separation > *previousGap ? flatSteps + 1 : 0;
            if (opening || flatSteps >= settings.flatOpeningSteps) {
                Candidate candidate;
                candidate.opening = previous;
                candidate.direct = !opening || previous.y >= tip.y - settings.directOpeningRows;
                if (candidate.direct)
                    return candidate;

                candidate.fit[0] = previous;
                candidate.fit[1] = p;
                candidate.rows = 2;
                auto last = p;
                int lastGap = *separation;
                for (int extra = step + 1; extra <= limit; ++extra) {
                    const auto q = pointAt(extra);
                    if (q.y > last.y || !available(q))
                        break;
                    const auto qGap = gap(q, side);
                    if (!qGap || *qGap < lastGap)
                        break;
                    if (q.y != last.y) {
                        if (candidate.rows >= settings.projectionRows)
                            break;
                        candidate.fit[candidate.rows++] = q;
                    } else if (side * (q.x - candidate.fit[candidate.rows - 1].x) > 0) {
                        candidate.fit[candidate.rows - 1] = q;
                    }
                    last = q;
                    lastGap = *qGap;
                }
                return candidate;
            }
            previous = p;
            previousGap = separation;
        }
        return std::nullopt;
    };

    const cv::Point tipPoint(tip.x, tip.y);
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

        for (int side : {-1, 1}) {
            const std::vector<cv::Point> *selected = nullptr;
            int start = 0, nearestDistance = 0;
            cv::Point touch;
            for (const auto &contour : contours) {
                // An open, thin outline can repeat pixels on the way back.
                if (contour.size() < settings.minimumContourPixels)
                    continue;
                std::array<cv::Point, settings.minimumContourPixels> distinct{};
                auto filled = distinct.begin();
                for (const auto &point : contour) {
                    if (std::find(distinct.begin(), filled, point) == filled)
                        *filled++ = point;
                    if (filled == distinct.end())
                        break;
                }
                if (filled != distinct.end())
                    continue;
                for (int i = 0; i < int(contour.size()); ++i) {
                    const auto p = contour[i] + roi.tl();
                    if (p.y > tip.y + 1)
                        continue;
                    const auto delta = p - tipPoint;
                    const int distance = delta.dot(delta);
                    if (selected && (distance > nearestDistance ||
                                     (distance == nearestDistance && p.y <= touch.y)))
                        continue;
                    const auto touchGap = gap(p, side);
                    if (!touchGap)
                        continue;
                    const bool touching =
                        p.y <= tip.y
                            ? *touchGap <= settings.pinchGap
                            : std::any_of(geometry.arc.begin(), geometry.arc.end(), [&](auto q) {
                                  return std::hypot(q.x - p.x, q.y - p.y) <= settings.pinchGap;
                              });
                    if (touching) {
                        selected = &contour;
                        start = i;
                        nearestDistance = distance;
                        touch = p;
                    }
                }
            }
            if (!selected)
                continue;

            PinchAttempt attempt;
            attempt.side = side;
            attempt.floor = floor;
            attempt.touch = {touch.x, touch.y};
            const auto label = labels.at<int>((*selected)[start]);
            if (front[label] > tip.y + settings.maximumForward) {
                attempt.decision = PinchDecision::ForwardShadow;
            } else {
                auto opening = trace(*selected, start, -1, side);
                const auto other = trace(*selected, start, 1, side);
                if (other && (!opening || nearer(*other, *opening)))
                    opening = other;
                if (opening) {
                    const auto &c = *opening;
                    attempt.opening = {c.opening.x, c.opening.y};
                    attempt.direct = c.direct;
                    if (!c.direct)
                        attempt.projectedX = projection(c, tip.y);
                    const bool aligned = attempt.projectedX && *attempt.projectedX >= targetLeft &&
                                         *attempt.projectedX <= targetRight;
                    attempt.decision = c.direct || aligned ? PinchDecision::Accepted
                                                           : PinchDecision::ProjectionMiss;
                }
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
