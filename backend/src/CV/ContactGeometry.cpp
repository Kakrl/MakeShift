#include "ContactGeometry.hpp"
#include "Constants.hpp"
#include <algorithm>
#include <set>

namespace makeshift::vision {
ContactGeometry distalGeometry(const ShadowMeasurements &diff, const std::vector<uint8_t> &mask,
                               const Fingertip &tip) {
    ContactGeometry result;
    const int w = diff.width, h = diff.height;
    int top = 0, left = tip.x, right = tip.x;
    for (int offset : {constants::crossSectionHeight, constants::fallbackCrossSectionHeight}) {
        top = tip.y - offset;
        left = right = tip.x;
        if (top < 0 || !mask[top * w + tip.x])
            continue;
        while (left > 0 && tip.x - left < tip.width && mask[top * w + left - 1])
            --left;
        while (right < w - 1 && right - tip.x < tip.width && mask[top * w + right + 1])
            ++right;
        result.complete =
            left > 0 && right < w - 1 && !mask[top * w + left - 1] && !mask[top * w + right + 1];
        if (result.complete)
            break;
    }
    std::set<int> contourSeen;
    const auto addContour = [&](int x, int y) {
        if (contourSeen.insert(y * w + x).second)
            result.arc.push_back({x, y});
    };
    if (result.complete) {
        std::set<int> interior;
        std::vector<int> pending;
        for (int x = left; x <= right; ++x) {
            const int i = top * w + x;
            interior.insert(i);
            pending.push_back(i);
        }
        for (size_t k = 0; k < pending.size(); ++k) {
            const int i = pending[k], x = i % w, y = i / w;
            if (y >= tip.y + constants::distalExtension || y == h - 1)
                result.unavailable = true;
            for (int dy = -1; dy <= 1; ++dy)
                for (int dx = -1; dx <= 1; ++dx) {
                    const int nx = x + dx, ny = y + dy, j = ny * w + nx;
                    if (nx >= left && nx <= right && ny >= top &&
                        ny <= tip.y + constants::distalExtension && ny < h && mask[j] &&
                        interior.insert(j).second)
                        pending.push_back(j);
                }
        }
        for (int x = left; x <= right; ++x) {
            int y = top;
            for (int row = top; row <= std::min(h - 1, tip.y + constants::distalExtension); ++row)
                if (interior.count(row * w + x))
                    y = row;
            addContour(x, y);
        }
        for (int y = top; y <= std::min(h - 1, tip.y + constants::distalExtension); ++y) {
            int first = -1, last = -1;
            for (int x = left; x <= right; ++x)
                if (interior.count(y * w + x)) {
                    if (first < 0)
                        first = x;
                    last = x;
                }
            if (first >= 0) {
                addContour(first, y);
                addContour(last, y);
            }
        }
    }

    return result;
}
} // namespace makeshift::vision
