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
    ShadowMeasurements out;
    out.width = current.cols;
    out.height = current.rows;
    out.rawDrop.resize(current.total());
    out.score.resize(current.total());
    out.valid.resize(current.total());
    cv::Mat referenceLuma(current.size(), CV_64FC1);
    for (int y = 0; y < current.rows; ++y) {
        for (int x = 0; x < current.cols; ++x) {
            const auto c = current.at<cv::Vec4b>(y, x), r = reference.at<cv::Vec4b>(y, x);
            const int i = y * current.cols + x;
            const auto luma = [&](const cv::Vec4b &p) {
                return 0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2];
            };
            const double yr = luma(r), raw = yr - luma(c);
            referenceLuma.at<double>(y, x) = r[3] ? yr : 0;
            out.rawDrop[i] = float(raw);
            out.valid[i] = c[3] && r[3] && yr >= constants::referenceFloor;
            if (out.valid[i])
                out.score[i] = float(raw);
        }
    }
    cv::Mat localPaper;
    const int radius = constants::inkRadius;
    cv::dilate(referenceLuma, localPaper,
               cv::getStructuringElement(cv::MORPH_RECT, {2 * radius + 1, 2 * radius + 1}));
    std::vector<uint8_t> ink(current.total()), donor(current.total());
    for (int y = 0; y < current.rows; ++y)
        for (int x = 0; x < current.cols; ++x) {
            const int i = y * current.cols + x;
            const double yr = referenceLuma.at<double>(y, x);
            ink[i] = yr < constants::referenceFloor ||
                     yr < constants::inkReferenceRatio * localPaper.at<double>(y, x);
            donor[i] = out.valid[i] && !ink[i] && (fingerMask.empty() || !fingerMask[i]);
            if (ink[i]) {
                out.valid[i] = 0;
                out.score[i] = 0;
            }
        }
    // Summed-area tables preserve the exact frozen-donor mean without scanning
    // a 7x7 neighborhood for every pixel in broad dark reference regions.
    const int stride = current.cols + 1;
    const size_t integralSize = size_t(stride) * (current.rows + 1);
    std::vector<int> counts(integralSize);
    std::vector<double> drops(integralSize);
    for (int y = 0; y < current.rows; ++y) {
        int rowCount = 0;
        double rowDrop = 0;
        for (int x = 0; x < current.cols; ++x) {
            const int i = y * current.cols + x;
            if (donor[i]) {
                ++rowCount;
                rowDrop += out.rawDrop[i];
            }
            const int above = y * stride + x + 1, here = above + stride;
            counts[here] = counts[above] + rowCount;
            drops[here] = drops[above] + rowDrop;
        }
    }
    const auto rectangle = [stride](const auto &table, int left, int top, int right, int bottom) {
        return table[bottom * stride + right] - table[top * stride + right] -
               table[bottom * stride + left] + table[top * stride + left];
    };
    for (int y = 0; y < current.rows; ++y)
        for (int x = 0; x < current.cols; ++x) {
            const int i = y * current.cols + x;
            if (!ink[i] || !current.at<cv::Vec4b>(y, x)[3] || !reference.at<cv::Vec4b>(y, x)[3] ||
                (!fingerMask.empty() && fingerMask[i]))
                continue;
            const int left = std::max(0, x - radius),
                      right = std::min(current.cols, x + radius + 1);
            const int top = std::max(0, y - radius),
                      bottom = std::min(current.rows, y + radius + 1);
            const int count = rectangle(counts, left, top, right, bottom);
            if (count < constants::inkMinimumDonors)
                continue;
            const bool horizontal = rectangle(counts, left, top, x, bottom) > 0 &&
                                    rectangle(counts, x + 1, top, right, bottom) > 0;
            const bool vertical = rectangle(counts, left, top, right, y) > 0 &&
                                  rectangle(counts, left, y + 1, right, bottom) > 0;
            if (horizontal || vertical) {
                out.score[i] = float(rectangle(drops, left, top, right, bottom) / count);
                out.valid[i] = 1;
            }
        }
    return out;
}
} // namespace makeshift::vision
