#include "Constants.hpp"
#include "FingerSegmentation.hpp"
#include "MaskCleanup.hpp"
#include "Pipeline.hpp"
#include <cmath>
#include <iostream>
#include <opencv2/imgproc.hpp>
#include <stdexcept>

using namespace makeshift::vision;
namespace {
void require(bool value, const char *message) {
    if (!value)
        throw std::runtime_error(message);
}
struct Fixture {
    ShadowMeasurements d;
    std::vector<uint8_t> fingers = std::vector<uint8_t>(10000),
                         region = std::vector<uint8_t>(10000, 1);
    Fixture() {
        d.width = d.height = 100;
        d.rawDrop.assign(10000, 0);
        d.score.assign(10000, 0);
        d.valid.assign(10000, 1);
    }
    int at(int x, int y) const { return y * d.width + x; }
    void box(int x, int y, int width, int height, float score) {
        for (int row = y; row < y + height; ++row)
            for (int col = x; col < x + width; ++col)
                d.score[at(col, row)] = score;
    }
    void run(bool closing = false) {
        cleanupClassifiedMasks(d, fingers, PixelRegion({d.width, d.height}, region), closing);
    }
};
void directionalRules() {
    const auto select = [](Fixture &f) {
        f.region.assign(10000, 0);
        f.region[f.at(50, 50)] = 1;
    };
    Fixture vertical;
    select(vertical);
    vertical.d.score[vertical.at(50, 49)] = 30;
    vertical.d.score[vertical.at(50, 51)] = 90;
    // Horizontal support retains the vertical repair.
    vertical.d.score[vertical.at(49, 50)] = 60;
    vertical.d.score[vertical.at(51, 50)] = 60;
    vertical.d.valid[vertical.at(50, 50)] = 0;
    vertical.run();
    require(vertical.d.score[vertical.at(50, 50)] == 60 && vertical.d.valid[vertical.at(50, 50)],
            "Vertical missing ink measurement becomes the average of two shadow donors");

    Fixture horizontal;
    select(horizontal);
    horizontal.d.score[horizontal.at(49, 50)] = 30;
    horizontal.d.score[horizontal.at(51, 50)] = 90;
    horizontal.run();
    require(horizontal.d.score[horizontal.at(50, 50)] == 60,
            "Horizontal clear gap becomes the exact donor average");

    Fixture remove;
    select(remove);
    remove.d.score[remove.at(50, 50)] = 90;
    remove.run();
    require(remove.d.score[remove.at(50, 50)] == 0,
            "Horizontal clear majority removes isolated shadow");

    Fixture finger;
    select(finger);
    finger.fingers[finger.at(49, 50)] = finger.fingers[finger.at(51, 50)] = 1;
    require(cleanupClassifiedMasks(finger.d, finger.fingers, PixelRegion({100, 100}, finger.region),
                                   false) &&
                finger.fingers[finger.at(50, 50)],
            "Two finger donors fill a finger and request fingertip extraction");
    finger.fingers[finger.at(49, 50)] = finger.fingers[finger.at(51, 50)] = 0;
    finger.run();
    require(finger.fingers[finger.at(50, 50)], "A clear majority never erases an existing finger");

    Fixture mixed;
    select(mixed);
    mixed.fingers[mixed.at(49, 50)] = 1;
    mixed.d.score[mixed.at(51, 50)] = 70;
    mixed.run();
    require(mixed.d.score[mixed.at(50, 50)] == 70 && !mixed.fingers[mixed.at(50, 50)],
            "Mixed finger/shadow support uses only the shadow donor score");

    Fixture order;
    select(order);
    order.d.score[order.at(50, 49)] = 30;
    order.d.score[order.at(50, 51)] = 90;
    order.run();
    require(order.d.score[order.at(50, 50)] == 0,
            "Horizontal clear majority reads and removes a vertical repair");

    Fixture frozen;
    select(frozen);
    frozen.region[frozen.at(51, 50)] = 1;
    frozen.d.score[frozen.at(49, 50)] = frozen.d.score[frozen.at(52, 50)] = 80;
    frozen.run();
    require(frozen.d.score[frozen.at(50, 50)] == 0 && frozen.d.score[frozen.at(51, 50)] == 0,
            "A horizontal pass cannot propagate its own writes");

    Fixture missing;
    select(missing);
    missing.d.observed.assign(10000, 1);
    missing.d.observed[missing.at(50, 50)] = 0;
    missing.d.score[missing.at(49, 50)] = missing.d.score[missing.at(51, 50)] = 80;
    missing.run();
    require(missing.d.score[missing.at(50, 50)] == 0,
            "Missing camera alpha is never reconstructed");

    Fixture preserve;
    select(preserve);
    preserve.d.rawDrop.assign(10000, -7);
    preserve.d.score[preserve.at(1, 1)] = 73;
    preserve.d.score[preserve.at(50, 50)] = -12;
    const auto raw = preserve.d.rawDrop;
    preserve.run();
    require(preserve.d.rawDrop == raw && preserve.d.score[preserve.at(1, 1)] == 73 &&
                preserve.d.score[preserve.at(50, 50)] == -12,
            "Raw drops, unselected scores and unchanged signed clear values remain exact");
}
void closingRules() {
    Fixture shadow;
    shadow.box(40, 40, 15, 15, 70);
    shadow.box(46, 40, 2, 15, 0);
    shadow.d.valid[shadow.at(46, 47)] = 0;
    shadow.region.assign(10000, 0);
    shadow.region[shadow.at(46, 47)] = 1;
    const auto raw = shadow.d.rawDrop;
    shadow.run(true);
    require(
        shadow.d.score[shadow.at(46, 47)] == 70 && shadow.d.valid[shadow.at(46, 47)] &&
            shadow.d.score[shadow.at(47, 47)] == 0 && shadow.d.rawDrop == raw,
        "3x3 closing fills a two-pixel shadow gap only in the write band, preserving raw drops");

    Fixture finger;
    for (int y = 40; y < 55; ++y)
        for (int x = 40; x < 55; ++x)
            finger.fingers[finger.at(x, y)] = x != 46 && x != 47;
    require(
        cleanupClassifiedMasks(finger.d, finger.fingers, PixelRegion({100, 100}, finger.region)),
        "Default closing requests fingertip extraction when a finger gap is filled");
    require(finger.fingers[finger.at(46, 47)] && finger.d.score[finger.at(46, 47)] == 0,
            "Closing finger gaps never turns finger labels into shadow scores");

    Fixture isolated;
    isolated.d.score[isolated.at(50, 50)] = 90;
    isolated.run(true);
    require(isolated.d.score[isolated.at(50, 50)] == 90,
            "Closing preserves isolated shadows instead of running directional removal");

    Fixture missing;
    missing.box(40, 40, 15, 15, 80);
    missing.d.observed.assign(10000, 1);
    missing.d.observed[missing.at(47, 47)] = 0;
    missing.d.score[missing.at(47, 47)] = 0;
    missing.d.score[missing.at(48, 47)] = std::nanf("");
    missing.run(true);
    require(missing.d.score[missing.at(47, 47)] == 0 &&
                std::isnan(missing.d.score[missing.at(48, 47)]),
            "Closing never writes missing-alpha or nonfinite pixels");
}
void targetedProcessing() {
    cv::Mat reference(480, 640, CV_8UC4, cv::Scalar(230, 230, 230, 255));
    reference(cv::Rect(300, 210, 1, 210)).setTo(cv::Scalar(100, 100, 100, 255));
    reference(cv::Rect(120, 210, 40, 40)).setTo(cv::Scalar(30, 30, 30, 255));
    auto frame = reference.clone();
    frame(cv::Rect(280, 220, 50, 150)).setTo(cv::Scalar(180, 180, 180, 255));
    frame(cv::Rect(290, 215, 15, 61)).setTo(cv::Scalar(150, 95, 75, 255));
    frame(cv::Rect(10, 10, 20, 60)).setTo(cv::Scalar(150, 95, 75, 255));
    const auto prepared = prepareShadowReference(reference);
    for (int octaves : {1, 2, 3}) {
        KeyboardGeometry geometry{
            {1.0 / 480, 0, -80.0 / 480, 0, 1.0 / 360, -60.0 / 360, 0, 0, 1}, {}, octaves};
        const auto regions = processingRegions(geometry, frame.size(), frame.size(), prepared.ink);
        const auto at = [](int x, int y) { return y * 640 + x; };
        require(regions.measurement.mask[at(300, 350)] && !regions.samples.mask[at(10, 10)] &&
                    regions.measurement.pixels.size() < frame.total() * 0.65,
                "Cached white/black neighborhoods skip most of the frame");
        require(regions.cleanup.mask[at(300, 350)] && !regions.cleanup.mask[at(340, 350)] &&
                    !regions.cleanup.mask[at(140, 230)],
                "Cleanup follows nearby reference edges, excluding clean paper and broad ink "
                "interiors");
        require(regions.cleanup.mask[at(302, 350)] && !regions.cleanup.mask[at(304, 350)],
                "Two-pixel reference-edge tolerance covers small shifts, not the rest of the key");
        const auto fullSeeds = seedFingers(frame, reference);
        auto seeds = seedFingers(frame, reference, &regions.samples);
        for (size_t i = 0; i < seeds.size(); ++i)
            require(
                seeds[i] == (regions.samples.mask[i] ? fullSeeds[i] : 0),
                "Regional RGB subtraction matches the full-frame oracle only in selected samples");
        const auto full = measureShadows(frame, reference, seeds);
        auto partial = measureRegionShadows(frame, reference, prepared, seeds, regions.measurement,
                                            regions.samples);
        for (size_t i = 0; i < partial.score.size(); ++i) {
            if (regions.measurement.mask[i])
                require(partial.valid[i] == full.valid[i] &&
                            partial.rawDrop[i] == full.rawDrop[i] &&
                            std::abs(partial.score[i] - full.score[i]) < 0.001,
                        "Cached regional luma and frozen ink donors match full-frame measurement");
            else
                require(!partial.valid[i] && partial.score[i] == 0,
                        "Skipped pixels remain unavailable rather than clear-paper evidence");
        }
        // Identical isolated artifacts: only the one near a reference line changes.
        for (int dy = -2; dy <= 2; ++dy)
            for (int dx = -2; dx <= 2; ++dx)
                partial.score[at(300 + dx, 350 + dy)] = 0;
        partial.score[at(300, 350)] = partial.score[at(340, 350)] = 90;
        partial.valid[at(300, 350)] = partial.valid[at(340, 350)] = 1;
        const auto before = partial.score;
        cleanupClassifiedMasks(partial, seeds, regions.cleanup, false);
        require(partial.score[at(300, 350)] <= 5 && partial.score[at(340, 350)] == 90,
                "Cleanup removes near-print artifacts and preserves identical artifacts elsewhere");
        for (size_t i = 0; i < before.size(); ++i)
            if (!regions.cleanup.mask[i])
                require(partial.score[i] == before[i], "Scores outside print bands remain exact");
        geometry.frameToSheet[5] = -59.5 / 360;
        const auto halfPixel =
            processingRegions(geometry, frame.size(), frame.size(), prepared.ink);
        geometry.frameToSheet[5] += 1e-12;
        const auto perturbed =
            processingRegions(geometry, frame.size(), frame.size(), prepared.ink);
        require(halfPixel.measurement.mask == perturbed.measurement.mask,
                "Subpixel arithmetic noise must not change masks at a half-pixel projection tie");
    }
    // Regional extraction must reject a finger cut off by the sample boundary.
    std::vector<uint8_t> mask(10000), region(10000);
    for (int y = 10; y <= 50; ++y)
        for (int x = 20; x < 40; ++x)
            mask[y * 100 + x] = region[y * 100 + x] = 1;
    const PixelRegion cropped({100, 100}, region);
    require(!identifyFingertipsFromMask(100, 100, mask).candidates.empty() &&
                identifyFingertipsFromMask(100, 100, mask, &cropped).candidates.empty(),
            "A processing-region cut cannot invent a fingertip");
}
} // namespace
int main() {
    try {
        directionalRules();
        closingRules();
        targetedProcessing();
        std::cout << "PASS 3x3 closing, legacy directional cleanup and regional measurements\n";
        return 0;
    } catch (const std::exception &error) {
        std::cerr << error.what() << '\n';
        return 1;
    }
}
