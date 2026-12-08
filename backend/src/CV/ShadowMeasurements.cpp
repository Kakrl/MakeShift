#include "ShadowMeasurements.hpp"
#include "Constants.hpp"
#include <stdexcept>

namespace makeshift::vision {
void validateImages(const cv::Mat &current, const cv::Mat &reference) {
    if (current.empty() || current.type() != CV_8UC4 || reference.type() != CV_8UC4 ||
        current.size() != reference.size() || current.cols > constants::analysisSide ||
        current.rows > constants::analysisSide)
        throw std::invalid_argument("Expected matching RGBA analysis images, at most 640 per side");
}
ShadowMeasurements measureShadows(const cv::Mat &current, const cv::Mat &reference) {
    validateImages(current, reference);
    ShadowMeasurements out;
    out.width = current.cols;
    out.height = current.rows;
    out.rawDrop.resize(current.total());
    out.score.resize(current.total());
    out.valid.resize(current.total());
    for (int y = 0; y < current.rows; ++y) {
        for (int x = 0; x < current.cols; ++x) {
            const auto c = current.at<cv::Vec4b>(y, x), r = reference.at<cv::Vec4b>(y, x);
            const int i = y * current.cols + x;
            const auto luma = [&](const cv::Vec4b &p) {
                return 0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2];
            };
            const double yr = luma(r), raw = yr - luma(c);
            out.rawDrop[i] = float(raw);
            out.valid[i] = c[3] && r[3] && yr >= constants::referenceFloor;
            if (out.valid[i])
                out.score[i] = float(raw);
        }
    }
    return out;
}
} // namespace makeshift::vision
