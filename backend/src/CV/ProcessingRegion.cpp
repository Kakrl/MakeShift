#include "ProcessingRegion.hpp"
#include "Constants.hpp"
#include <algorithm>
#include <cmath>
#include <opencv2/imgproc.hpp>
#include <stdexcept>

namespace makeshift::vision {
PixelRegion::PixelRegion(cv::Size dimensions, std::vector<uint8_t> binary)
    : size(dimensions), mask(std::move(binary)) {
    if (size.width < 1 || size.height < 1 || size.width > constants::analysisSide ||
        size.height > constants::analysisSide || mask.size() != size_t(size.area()))
        throw std::invalid_argument("Invalid processing region dimensions");
    for (size_t i = 0; i < mask.size(); ++i) {
        if (mask[i] > 1)
            throw std::invalid_argument("Expected binary processing region");
        if (mask[i])
            pixels.push_back(int(i));
    }
}
ProcessingRegions processingRegions(const KeyboardGeometry &g, cv::Size native, cv::Size analysis,
                                    const std::vector<uint8_t> &referenceInk) {
    const auto inverse = invertHomography(g.frameToSheet);
    if (!inverse || g.octaves < constants::minimumOctaves ||
        g.octaves > constants::maximumOctaves || native.width < analysis.width ||
        native.height < analysis.height || analysis.width < 1 || analysis.height < 1 ||
        analysis.width > constants::analysisSide || analysis.height > constants::analysisSide ||
        referenceInk.size() != size_t(analysis.area()))
        throw std::invalid_argument("Invalid processing region geometry");
    cv::Mat targets(analysis, CV_8UC1, cv::Scalar(0));
    const double span =
        (7 * g.octaves + 1) * constants::whitePitchMm - 2 * constants::markerInsetMm;
    const double verticalSpan =
        constants::whiteLengthMm / (constants::keyBottom - constants::keyTop);
    const auto point = [&](double xMm, double yMm) {
        const auto p = projectPoint(*inverse, {(xMm - constants::markerInsetMm) / span,
                                               constants::keyTop + yMm / verticalSpan});
        if (!p || std::abs(p->x * analysis.width / native.width) > 100000 ||
            std::abs(p->y * analysis.height / native.height) > 100000)
            throw std::invalid_argument("Unbounded processing region projection");
        // Stabilize half-pixel ties across native/WASM homography arithmetic.
        const auto raster = [](double value) { return int(std::floor(value + 0.5 + 1e-6)); };
        return cv::Point(raster(p->x * analysis.width / native.width),
                         raster(p->y * analysis.height / native.height));
    };
    const auto patch = [&](double left, double right, double top, double bottom) {
        const std::vector<cv::Point> polygon{point(left, top), point(right, top),
                                             point(right, bottom), point(left, bottom)};
        cv::fillConvexPoly(targets, polygon, cv::Scalar(1));
    };
    const int count = 7 * g.octaves + 1;
    for (int key = 0; key < count; ++key)
        patch(key * constants::whitePitchMm, (key + 1) * constants::whitePitchMm,
              constants::whiteLengthMm - constants::whiteTargetDepthMm, constants::whiteLengthMm);
    for (int octave = 0; octave < g.octaves; ++octave)
        for (int boundary : constants::blackBoundaries) {
            const double center = (7 * octave + boundary) * constants::whitePitchMm;
            const double left = center - constants::blackWidthMm / 2;
            const double right = center + constants::blackWidthMm / 2;
            const double top = constants::blackLengthMm - constants::blackTargetDepthMm;
            patch(left + 1, right - 1, top, constants::blackLengthMm - 2);
        }
    const auto expanded = [](const cv::Mat &mask, int radius) {
        cv::Mat result;
        const int side = 2 * radius + 1;
        cv::dilate(mask, result, cv::getStructuringElement(cv::MORPH_RECT, {side, side}));
        return result;
    };
    auto measurement = expanded(targets, constants::pressContextPixels);
    auto samples = expanded(measurement, constants::inkRadius);
    // The empty reference supplies actual printed boundaries, including rails
    // and blurred/gray line artifacts. Filled black interiors are not cleanup areas.
    cv::Mat ink(analysis, CV_8UC1, const_cast<uint8_t *>(referenceInk.data()));
    cv::Mat interior, edges, lines;
    cv::erode(ink, interior, cv::getStructuringElement(cv::MORPH_RECT, {3, 3}));
    cv::subtract(ink, interior, edges);
    lines = expanded(edges, constants::cleanupLineRadius);
    cv::bitwise_and(lines, measurement, lines);
    const auto region = [](const cv::Mat &mask) {
        return PixelRegion(mask.size(), {mask.data, mask.data + mask.total()});
    };
    return {region(measurement), region(samples), region(lines)};
}
} // namespace makeshift::vision
