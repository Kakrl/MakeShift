#include "ShadowMeasurements.hpp"
#include "Constants.hpp"
#include <algorithm>
#include <opencv2/imgproc.hpp>
#include <stdexcept>

namespace makeshift::vision {
void validateImages(const cv::Mat &current, const cv::Mat &reference) {
    if (current.empty() || current.type() != CV_8UC4 || reference.type() != CV_8UC4 ||
        current.size() != reference.size() || current.cols > constants::analysisSide ||
        current.rows > constants::analysisSide)
        throw std::invalid_argument("Expected matching RGBA analysis images, at most 640 per side");
}
ShadowMeasurements measureShadows(const cv::Mat &current, const cv::Mat &reference,
                                  const std::vector<uint8_t> &fingerMask) {
    validateImages(current, reference);
    if (!fingerMask.empty() &&
        (fingerMask.size() != current.total() ||
         std::any_of(fingerMask.begin(), fingerMask.end(), [](auto v) { return v > 1; })))
        throw std::invalid_argument("Expected empty or matching binary finger mask");
    const auto prepared = prepareShadowReference(reference);
    ShadowMeasurements out;
    out.width = current.cols;
    out.height = current.rows;
    out.rawDrop.resize(current.total());
    out.score.resize(current.total());
    out.valid.resize(current.total());
    out.observed.resize(current.total());
    for (int y = 0; y < current.rows; ++y)
        for (int x = 0; x < current.cols; ++x) {
            const int i = y * current.cols + x;
            const auto c = current.at<cv::Vec4b>(y, x), r = reference.at<cv::Vec4b>(y, x);
            out.rawDrop[i] =
                float(prepared.luma[i] - (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]));
            out.observed[i] = c[3] && r[3];
            out.valid[i] = out.observed[i] && prepared.luma[i] >= constants::referenceFloor;
            if (out.valid[i])
                out.score[i] = out.rawDrop[i];
        }
    // Ink identification selects later recovery; it never changes direct measurements.
    return out;
}
ShadowReference prepareShadowReference(const cv::Mat &reference) {
    validateImages(reference, reference);
    ShadowReference out{reference.size(), std::vector<double>(reference.total()),
                        std::vector<uint8_t>(reference.total())};
    cv::Mat luma(reference.size(), CV_64FC1), maximum;
    for (int y = 0; y < reference.rows; ++y)
        for (int x = 0; x < reference.cols; ++x) {
            const auto r = reference.at<cv::Vec4b>(y, x);
            const double value = 0.2126 * r[0] + 0.7152 * r[1] + 0.0722 * r[2];
            out.luma[y * reference.cols + x] = value;
            luma.at<double>(y, x) = r[3] ? value : 0;
        }
    const int side = 2 * constants::inkRadius + 1;
    cv::dilate(luma, maximum, cv::getStructuringElement(cv::MORPH_RECT, {side, side}));
    for (int y = 0; y < reference.rows; ++y)
        for (int x = 0; x < reference.cols; ++x) {
            const double value = luma.at<double>(y, x);
            out.ink[y * reference.cols + x] =
                value < constants::referenceFloor ||
                (maximum.at<double>(y, x) - value >= constants::inkMinimumContrast &&
                 value < constants::inkReferenceRatio * maximum.at<double>(y, x));
        }
    return out;
}
ShadowMeasurements measureRegionShadows(const cv::Mat &current, const cv::Mat &reference,
                                        const ShadowReference &prepared,
                                        const std::vector<uint8_t> &fingers,
                                        const PixelRegion &measurement,
                                        const PixelRegion &samples) {
    validateImages(current, reference);
    const auto n = current.total();
    if (prepared.size != current.size() || prepared.luma.size() != n || prepared.ink.size() != n ||
        fingers.size() != n || measurement.size != current.size() || samples.size != current.size())
        throw std::invalid_argument("Invalid cached shadow regions");
    ShadowMeasurements out;
    out.width = current.cols;
    out.height = current.rows;
    out.rawDrop.resize(n);
    out.score.resize(n);
    out.valid.resize(n);
    out.observed.resize(n);
    for (const int i : samples.pixels) {
        const auto c = current.at<cv::Vec4b>(i / current.cols, i % current.cols);
        out.rawDrop[i] = float(prepared.luma[i] - (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]));
    }
    for (const int i : measurement.pixels) {
        const int x = i % current.cols, y = i / current.cols;
        if (!current.at<cv::Vec4b>(y, x)[3] || !reference.at<cv::Vec4b>(y, x)[3])
            continue;
        out.observed[i] = 1;
        out.valid[i] = prepared.luma[i] >= constants::referenceFloor;
        if (out.valid[i])
            out.score[i] = out.rawDrop[i];
    }
    return out;
}
} // namespace makeshift::vision
