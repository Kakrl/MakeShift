#include "Constants.hpp"
#include "ContactDetection.hpp"
#include "PinchContact.hpp"
#include <cmath>
#include <iostream>
#include <limits>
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
    std::vector<uint8_t> mask = std::vector<uint8_t>(100 * 100);
    Fingertip tip{1, 50, 60, 1, 20};
    Fixture() {
        d.width = d.height = 100;
        d.rawDrop.resize(10000);
        d.score.resize(10000);
        d.valid.assign(10000, 1);
        for (int y = 15; y <= 60; ++y)
            for (int x = 40; x <= 59; ++x)
                mask[y * 100 + x] = 1;
    }
    void pixel(int x, int y, float score) { d.score[y * 100 + x] = score; }
    void wedge(float score = 50, int onset = 0, bool right = true) {
        for (int up = 0; up <= 12; ++up) {
            const int width = up < onset ? 1 : 1 + up - onset;
            for (int step = 1; step <= width; ++step)
                pixel(right ? 59 + step : 40 - step, 60 - up, score);
        }
    }
    std::optional<bool> result() {
        return pinchContact(d, mask, tip, distalGeometry(d, mask, tip));
    }
};
void positiveShapes() {
    for (float strength : {30, 50, 65, 90}) {
        Fixture f;
        f.wedge(strength);
        require(f.result() == true, "Immediate widening is accepted at each cumulative band");
    }
    Fixture left;
    left.wedge(50, 0, false);
    require(left.result() == true, "Either side can supply the opening");
    Fixture gradual;
    for (int up = 0; up <= 16; ++up)
        for (int step = 1; step <= 1 + (up + 1) / 2; ++step)
            gradual.pixel(59 + step, 60 - up, 50);
    require(gradual.result() == true,
            "A gradual but continuing opening need not meet a fixed widening slope");
    Fixture angled;
    std::fill(angled.mask.begin(), angled.mask.end(), 0);
    for (int y = 15; y <= 60; ++y) {
        const int shift = (60 - y) / 3;
        for (int x = 40 + shift; x <= 59 + shift; ++x)
            angled.mask[y * 100 + x] = 1;
    }
    for (int up = 0; up <= 12; ++up)
        for (int step = 1; step <= 1 + up; ++step)
            angled.pixel(59 + up / 3 + step, 60 - up, 50);
    require(angled.result() == true,
            "Horizontal separation is measured from the angled finger at the same row");
    Fixture mixed;
    mixed.wedge();
    for (int y = 60; y <= 72; ++y)
        for (int x = 36; x <= 39; ++x)
            mixed.pixel(x, y, 90);
    require(mixed.result() == true, "A separate forward component does not veto a qualifying band");
    Fixture side;
    side.wedge(50, 1);
    require(side.result() == true, "A nearby side pinch can open across two adjacent rows");
}
void hoverShapes() {
    Fixture empty;
    require(empty.result() == false, "Clear paper has no contact evidence");
    Fixture faint;
    faint.wedge(20);
    require(faint.result() == false, "The cyan threshold is strict");
    Fixture parallel;
    for (int y = 42; y <= 60; ++y)
        for (int x = 60; x <= 62; ++x)
            parallel.pixel(x, y, 90);
    require(parallel.result() == false, "Dark parallel strips do not replace a widening outline");
    Fixture delayed;
    delayed.wedge(50, 7);
    require(delayed.result() == true,
            "A delayed opening projecting into the fingertip is accepted");
    Fixture farBehind;
    for (int up = 7; up <= 19; ++up)
        for (int step = 1; step <= 1 + up - 7; ++step)
            farBehind.pixel(59 + step, 60 - up, 50);
    require(farBehind.result() == true,
            "A late side contour can be related to the tip by projection");
    Fixture detached;
    for (int y = 63; y <= 73; ++y)
        for (int x = 38; x <= 65; ++x)
            detached.pixel(x, y, 90);
    require(detached.result() == false, "A displaced forward shadow has no near-tip pinch");
    Fixture forward;
    for (int down = 1; down <= 12; ++down)
        for (int x = 49; x <= 50 + down / 4; ++x)
            forward.pixel(x, 60 + down, 50);
    require(forward.result() == false, "Distance gained mainly forward is not a side opening");
    Fixture kink;
    kink.pixel(60, 60, 50);
    kink.pixel(61, 59, 50);
    kink.pixel(62, 58, 50);
    require(kink.result() == true, "A two-row outward line is enough without six pixels of travel");
}
void rowGapAndFrontRules() {
    Fixture shortOpening;
    shortOpening.pixel(60, 60, 65);
    shortOpening.pixel(61, 59, 65);
    require(shortOpening.result() == true,
            "Two adjacent rows with just one pixel of horizontal growth suffice");
    Fixture onePoint;
    onePoint.pixel(60, 60, 65);
    require(onePoint.result() == false, "A single point has no opening direction");
    Fixture twoParallelRows;
    twoParallelRows.pixel(60, 60, 65);
    twoParallelRows.pixel(60, 59, 65);
    require(twoParallelRows.result() == false, "Two rows with equal horizontal gap do not open");
    Fixture flat;
    for (int x = 49; x <= 54; ++x)
        flat.pixel(x, 61, 65);
    require(flat.result() == true, "A flat front line opens horizontally from tip.x");
    Fixture forwardBoundary;
    for (int x = 49; x <= 54; ++x)
        forwardBoundary.pixel(x, 61, 65);
    forwardBoundary.pixel(54, 62, 65);
    require(forwardBoundary.result() == true, "Exactly two pixels forward is allowed");
    forwardBoundary.pixel(54, 63, 65);
    require(forwardBoundary.result() == false,
            "A connected band three pixels forward vetoes its sideways opening");
    Fixture diagonal;
    for (int step = 0; step <= 5; ++step)
        diagonal.pixel(60 + step, 60 + step, 65);
    require(diagonal.result() == false,
            "Equal forward/side displacement does not bypass the band forward limit");
    Fixture verticalFront;
    verticalFront.pixel(50, 61, 65);
    verticalFront.pixel(50, 62, 65);
    require(verticalFront.result() == false,
            "Forward motion alone never grows the horizontal front gap");
    Fixture strongerBand;
    strongerBand.wedge(65);
    for (int y = 60; y <= 65; ++y)
        strongerBand.pixel(60, y, 30);
    require(strongerBand.result() == true,
            "A cyan forward veto does not discard a separate qualifying yellow threshold");
    Fixture narrowCorridor;
    narrowCorridor.wedge();
    for (int y = 42; y <= 60; ++y)
        for (int x = 62; x <= 75; ++x)
            narrowCorridor.mask[y * 100 + x] = 1;
    require(narrowCorridor.result() == true,
            "A two-pixel corridor can supply the requested one-pixel two-row opening");
    Fixture angledParallel;
    std::fill(angledParallel.mask.begin(), angledParallel.mask.end(), 0);
    for (int y = 15; y <= 60; ++y) {
        const int shift = (60 - y) / 2;
        for (int x = 40 + shift; x <= 59 + shift; ++x)
            angledParallel.mask[y * 100 + x] = 1;
        angledParallel.pixel(60 + shift, y, 65);
    }
    require(angledParallel.result() == false,
            "An angled contour parallel to the finger has constant same-row gap");
    Fixture lateWithinTip;
    lateWithinTip.pixel(60, 60, 65);
    lateWithinTip.pixel(60, 59, 65);
    lateWithinTip.pixel(60, 58, 65);
    lateWithinTip.pixel(61, 57, 65);
    require(lateWithinTip.result() == true,
            "Opening anywhere in the near-tip rows has no two-pixel travel deadline");
}
void delayedProjectionAndBudget() {
    Fixture boundary;
    boundary.pixel(60, 46, 65);
    boundary.pixel(61, 45, 65);
    PinchContactDiagnostics diagnostics;
    auto result =
        pinchContact(boundary.d, boundary.mask, boundary.tip,
                     distalGeometry(boundary.d, boundary.mask, boundary.tip), &diagnostics);
    require(result == true && diagnostics.searchTop == 45,
            "An opening spanning rows fourteen/fifteen behind the tip is inside the limit");
    require(diagnostics.attempts.size() == 1 && !diagnostics.attempts[0].direct &&
                diagnostics.attempts[0].projectedX.has_value(),
            "A delayed contour records its extrapolation instead of using direct acceptance");
    Fixture beyond;
    beyond.pixel(60, 45, 65);
    beyond.pixel(61, 44, 65);
    require(beyond.result() == false, "An opening needing row sixteen is outside the limit");

    const auto miss = [](Fixture &f, int y) {
        f.pixel(60, y, 65);
        for (int x = 61; x <= 75; ++x)
            f.pixel(x, y - 1, 65);
    };
    const auto hit = [](Fixture &f, int y) {
        for (int up = 0; up <= 3; ++up)
            f.pixel(60 + up, y - up, 65);
    };
    Fixture second;
    miss(second, 58);
    hit(second, 54);
    result = pinchContact(second.d, second.mask, second.tip,
                          distalGeometry(second.d, second.mask, second.tip), &diagnostics);
    require(result == true && diagnostics.attempts.size() == 2 &&
                diagnostics.attempts[0].decision == PinchDecision::ProjectionMiss &&
                diagnostics.attempts[1].decision == PinchDecision::Accepted,
            "A failed first outline permits the second, deduplicated across all brightness levels");
    require(diagnostics.attempts[0].opening.y > diagnostics.attempts[1].opening.y,
            "Candidates are attempted from the fingertip upward");
    Fixture third;
    miss(third, 58);
    miss(third, 54);
    hit(third, 50);
    result = pinchContact(third.d, third.mask, third.tip,
                          distalGeometry(third.d, third.mask, third.tip), &diagnostics);
    require(result == false && diagnostics.attempts.size() == 2,
            "Two failed outlines exhaust the side even when a third would project correctly");
    for (int up = 0; up <= 3; ++up)
        third.pixel(39 - up, 54 - up, 65);
    require(third.result() == true, "The other side retains its own candidate budget");

    Fixture otherSide;
    for (int y : {58, 54}) {
        otherSide.pixel(39, y, 65);
        for (int x = 24; x <= 38; ++x)
            otherSide.pixel(x, y - 1, 65);
    }
    hit(otherSide, 54);
    result = pinchContact(otherSide.d, otherSide.mask, otherSide.tip,
                          distalGeometry(otherSide.d, otherSide.mask, otherSide.tip), &diagnostics);
    require(result == true && diagnostics.attempts.size() == 3 &&
                diagnostics.attempts[0].side == -1 && diagnostics.attempts[1].side == -1 &&
                diagnostics.attempts[2].side == 1,
            "Exhausting the left side still allows the right side to accept");

    Fixture endpoint;
    endpoint.pixel(60, 50, 65);
    endpoint.pixel(61, 49, 65);
    endpoint.pixel(62, 49, 65);
    result = pinchContact(endpoint.d, endpoint.mask, endpoint.tip,
                          distalGeometry(endpoint.d, endpoint.mask, endpoint.tip), &diagnostics);
    require(result == true && diagnostics.attempts[0].projectedX &&
                std::abs(*diagnostics.attempts[0].projectedX - 40) < 1e-9,
            "Projection onto the inclusive distal-finger edge is allowed");
    endpoint.pixel(63, 49, 65);
    require(endpoint.result() == false, "A late outward slope projecting beside the finger fails");
}
void unavailableEvidence() {
    Fixture f;
    f.wedge();
    for (int y = 0; y < 100; ++y)
        for (int x = 61; x < 100; ++x)
            f.d.valid[y * 100 + x] = 0;
    require(f.result() != true, "Missing samples cannot form an opening boundary");
    Fixture nonfinite;
    nonfinite.wedge(std::numeric_limits<float>::quiet_NaN());
    require(nonfinite.result() != true, "Nonfinite shadow samples are not evidence");
    Fixture blocked;
    blocked.wedge();
    for (int y = 42; y <= 60; ++y)
        for (int x = 61; x <= 75; ++x)
            blocked.mask[y * 100 + x] = 1;
    require(blocked.result() != true,
            "A neighboring finger leaving only a constant one-pixel gap cannot supply opening");
    Fixture missingSeed;
    missingSeed.wedge();
    missingSeed.mask[56 * 100 + 50] = 0;
    require(missingSeed.result() == true,
            "A missing four-row seed falls back to the seven-row cross-section");
    missingSeed.mask[53 * 100 + 50] = 0;
    require(!missingSeed.result().has_value(),
            "Missing seeds at both four and seven rows still return Unknown");
    require(!pinchContact(f.d, f.mask, f.tip, {}).has_value(),
            "Incomplete fingertip geometry stays unknown");
}
void inkCannotHideForwardShadow() {
    Fixture f;
    f.wedge(70);
    for (int y = 61; y <= 69; ++y)
        for (int x = 30; x <= 75; ++x)
            f.pixel(x, y, 70);
    // The line separates the touching wedge from its excessive forward tail.
    cv::Mat reference(100, 100, CV_8UC4, cv::Scalar(220, 220, 220, 255));
    auto frame = reference.clone();
    for (int y = 0; y < 100; ++y)
        for (int x = 0; x < 100; ++x) {
            const auto value = uint8_t(220 - f.d.score[y * 100 + x]);
            frame.at<cv::Vec4b>(y, x) = {value, value, value, 255};
        }
    reference.row(61).setTo(cv::Scalar(80, 80, 80, 255));
    frame.row(61).setTo(cv::Scalar(75, 75, 75, 255));
    auto old = f.d;
    for (int x = 0; x < 100; ++x)
        old.score[61 * 100 + x] = 5;
    require(pinchContact(old, f.mask, f.tip, distalGeometry(old, f.mask, f.tip)) == true,
            "A raw low-contrast ink line used to split off a forward tail and accept");
    f.d = measureShadows(frame, reference, f.mask);
    require(f.result() != true,
            "Averaged paper drops reconnect the hidden forward tail and veto the press");
}
void productionRouting() {
    Fixture f;
    FingertipEstimate fingers{f.mask, {f.tip}};
    KeyboardGeometry keyboard{{0.01, 0, 0, 0, 0.01, 0, 0, 0, 1}, {}, 1};
    // This is enough for the old light fallback, but has no outward-opening contour.
    for (int y = 54; y <= 60; ++y)
        for (int x : {37, 38, 39, 60, 61, 62})
            f.pixel(x, y, 10);
    const auto expected =
        constants::pinchContactEnabled ? ContactState::Released : ContactState::Pressed;
    require(detectContacts(f.d, fingers, keyboard, {100, 100})[0].state == expected,
            "Only legacy mode allows the light-only acceptance");
    f.wedge();
    require(detectContacts(f.d, fingers, keyboard, {100, 100})[0].state == ContactState::Pressed,
            "Production selects the experimental pinch detector");
    require(detectContacts(f.d, fingers, {}, {100, 100})[0].state == ContactState::Released,
            "The existing keyboard eligibility gate remains required");
}
} // namespace
int main() {
    try {
        positiveShapes();
        hoverShapes();
        rowGapAndFrontRules();
        delayedProjectionAndBudget();
        unavailableEvidence();
        inkCannotHideForwardShadow();
        productionRouting();
        std::cout << "PASS pinch onset, cumulative bands, same-row opening, hover rejection, "
                     "unavailable evidence and production routing\n";
    } catch (const std::exception &error) {
        std::cerr << error.what() << '\n';
        return 1;
    }
}
