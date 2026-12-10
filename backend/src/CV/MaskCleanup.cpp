#include "MaskCleanup.hpp"
#include "Constants.hpp"
#include <algorithm>
#include <cmath>
#include <opencv2/imgproc.hpp>
#include <stdexcept>

namespace makeshift::vision {
bool cleanupClassifiedMasks(ShadowMeasurements &d, std::vector<uint8_t> &fingers,
                            const PixelRegion &region, bool closing) {
    const auto n = size_t(std::max(0, d.width)) * std::max(0, d.height);
    if (!n || n > constants::maximumPixels || region.size != cv::Size(d.width, d.height) ||
        fingers.size() != n || region.mask.size() != n || d.score.size() != n ||
        d.valid.size() != n || d.rawDrop.size() != n ||
        (!d.observed.empty() && d.observed.size() != n))
        throw std::invalid_argument("Expected matching classified masks and processing region");
    if (region.pixels.empty())
        return false;
    bool fingersChanged = false;
    if (closing) {
        // Close the binary finger mask and scalar shadow scores independently.
        // Finger labels must never become numerical shadow-score donors.
        cv::Mat fingerInput(d.height, d.width, CV_8UC1, cv::Scalar(0));
        cv::Mat shadowInput(d.height, d.width, CV_32FC1, cv::Scalar(0));
        for (size_t i = 0; i < n; ++i) {
            if ((!d.observed.empty() && !d.observed[i]) || !std::isfinite(d.score[i]))
                continue;
            fingerInput.ptr<uint8_t>()[i] = fingers[i] ? 1 : 0;
            if (!fingers[i] && d.valid[i] && d.score[i] > constants::clearFloor)
                shadowInput.ptr<float>()[i] = d.score[i];
        }
        const auto kernel = cv::getStructuringElement(cv::MORPH_RECT, cv::Size(3, 3));
        cv::Mat closedFingers, closedShadows;
        cv::morphologyEx(fingerInput, closedFingers, cv::MORPH_CLOSE, kernel);
        cv::morphologyEx(shadowInput, closedShadows, cv::MORPH_CLOSE, kernel);
        for (const int i : region.pixels) {
            if (fingers[i] || (!d.observed.empty() && !d.observed[i]) || !std::isfinite(d.score[i]))
                continue;
            if (closedFingers.ptr<uint8_t>()[i]) {
                fingers[i] = 1;
                fingersChanged = true;
            } else if (closedShadows.ptr<float>()[i] > constants::clearFloor &&
                       (!d.valid[i] || closedShadows.ptr<float>()[i] > d.score[i])) {
                d.score[i] = closedShadows.ptr<float>()[i];
                d.valid[i] = 1;
            }
        }
        return fingersChanged;
    }
    // Freeze each pass: horizontal reads vertical results, never its own writes.
    for (const bool horizontal : {false, true}) {
        const auto scores = d.score;
        const auto valid = d.valid;
        const auto mask = fingers;
        const auto classified = [&](int i) {
            return mask[i] ||
                   (valid[i] && std::isfinite(scores[i]) && scores[i] > constants::clearFloor);
        };
        for (const int i : region.pixels) {
            const int x = i % d.width, y = i / d.width;
            if (mask[i] || !std::isfinite(scores[i]) || (!d.observed.empty() && !d.observed[i]))
                continue;
            if (horizontal ? (x == 0 || x + 1 == d.width) : (y == 0 || y + 1 == d.height))
                continue;
            const int step = horizontal ? 1 : d.width;
            const int a = i - step, b = i + step;
            // Missing camera samples are not usable evidence of clear paper.
            if ((!d.observed.empty() && (!d.observed[a] || !d.observed[b])) ||
                !std::isfinite(scores[a]) || !std::isfinite(scores[b]))
                continue;
            if (!classified(i) && classified(a) && classified(b)) {
                if (mask[a] && mask[b]) {
                    fingers[i] = 1;
                    fingersChanged = true;
                } else {
                    // A finger has no shadow score; average only shadow donors.
                    const int count = int(!mask[a]) + int(!mask[b]);
                    d.score[i] = float(((!mask[a] ? double(scores[a]) : 0.0) +
                                        (!mask[b] ? double(scores[b]) : 0.0)) /
                                       count);
                    d.valid[i] = 1;
                }
            } else if (horizontal && classified(i) && !classified(a) && !classified(b)) {
                d.score[i] = 0;
                d.valid[i] = 1;
            }
        }
    }
    return fingersChanged;
}
} // namespace makeshift::vision
