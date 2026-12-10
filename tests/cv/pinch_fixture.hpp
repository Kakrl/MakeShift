#pragma once
#include <algorithm>
#include <opencv2/core.hpp>

namespace makeshift::vision::test {
// Neutral, widening side shadows for synthetic contact/lifecycle fixtures.
// This supplies onset evidence; it does not model physical contact accuracy.
inline void addContactShadow(cv::Mat &image, int left, int right, int bottom) {
    for (int up = 0; up <= 8; ++up) {
        const int y = bottom - up;
        if (y < 0 || y >= image.rows)
            continue;
        for (int step = 1; step <= std::min(5, 1 + up); ++step)
            for (int x : {left - step, right + step}) {
                if (x < 0 || x >= image.cols)
                    continue;
                auto &pixel = image.at<cv::Vec4b>(y, x);
                if (pixel[0] == pixel[1] && pixel[1] == pixel[2])
                    pixel = {180, 180, 180, 255};
            }
    }
}
} // namespace makeshift::vision::test
