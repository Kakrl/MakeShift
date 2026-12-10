#pragma once
#include "ProcessingRegion.hpp"
#include <cstdint>
#include <opencv2/core.hpp>
#include <vector>

namespace makeshift::vision {
struct ShadowMeasurements {
    int width = 0, height = 0;
    // Direct measured drop; reference ink only selects the later recovery region.
    std::vector<float> rawDrop, score;
    std::vector<uint8_t> valid;
    // Internal alpha availability, distinct from usable shadow evidence over ink.
    std::vector<uint8_t> observed;
};
void validateImages(const cv::Mat &current, const cv::Mat &reference);
ShadowMeasurements measureShadows(const cv::Mat &current, const cv::Mat &reference,
                                  const std::vector<uint8_t> &fingerMask = {});
struct ShadowReference {
    cv::Size size;
    std::vector<double> luma;
    std::vector<uint8_t> ink;
};
ShadowReference prepareShadowReference(const cv::Mat &reference);
ShadowMeasurements measureRegionShadows(const cv::Mat &current, const cv::Mat &reference,
                                        const ShadowReference &prepared,
                                        const std::vector<uint8_t> &fingers,
                                        const PixelRegion &measurement, const PixelRegion &samples);
} // namespace makeshift::vision
