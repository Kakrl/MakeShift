#pragma once
#include "KeyboardGeometry.hpp"

namespace makeshift::vision {
// Built only when reference geometry or frame dimensions change.
struct PixelRegion {
    cv::Size size;
    std::vector<uint8_t> mask;
    std::vector<int> pixels;
    PixelRegion() = default;
    PixelRegion(cv::Size dimensions, std::vector<uint8_t> binary);
};
struct ProcessingRegions {
    PixelRegion measurement, samples, cleanup;
};
ProcessingRegions processingRegions(const KeyboardGeometry &geometry, cv::Size native,
                                    cv::Size analysis, const std::vector<uint8_t> &referenceInk);
} // namespace makeshift::vision
