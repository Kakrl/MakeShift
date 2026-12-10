#include "Constants.hpp"
#include "ContactDetection.hpp"
#include "MaskCleanup.hpp"
#include "PinchContact.hpp"
#include <algorithm>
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
    require(kink.result() == true,
            "Three distinct contour pixels allow a small but valid side opening");
}
void rowGapAndFrontRules() {
    Fixture shortOpening;
    shortOpening.pixel(60, 60, 65);
    shortOpening.pixel(61, 59, 65);
    require(shortOpening.result() == false, "Two-pixel contour fragments are ignored");
    shortOpening.pixel(62, 59, 65);
    require(shortOpening.result() == true,
            "A three-pixel outline can open with just one pixel of same-row gap growth");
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
void searchBoundsAndProjection() {
    Fixture boundary;
    boundary.pixel(60, 51, 30);
    boundary.pixel(61, 50, 30);
    boundary.pixel(62, 50, 30);
    PinchContactDiagnostics diagnostics;
    const auto result =
        pinchContact(boundary.d, boundary.mask, boundary.tip,
                     distalGeometry(boundary.d, boundary.mask, boundary.tip), &diagnostics);
    require(result == true && diagnostics.searchTop == 50,
            "An opening spanning rows nine and ten behind the tip is inside the limit");
    require(diagnostics.attempts.size() == 1 && !diagnostics.attempts[0].direct &&
                diagnostics.attempts[0].projectedX.has_value(),
            "A delayed contour still uses its projection to the fingertip");
    Fixture beyond;
    beyond.wedge(30, 12);
    for (int up = 13; up <= 17; ++up)
        beyond.pixel(60 + up - 12, 60 - up, 30);
    require(beyond.result() == false, "A shadow opening thirteen rows back is outside the limit");

    for (int steps : {10, 11}) {
        Fixture trace;
        for (int x = 60; x < 60 + steps; ++x)
            trace.pixel(x, 60, 30);
        trace.pixel(60 + steps, 59, 30);
        require(trace.result() == (steps == 10),
                "Onset evidence is accepted through the tenth contour step");
    }

    Fixture endpoint;
    for (int y = 15; y <= 60; ++y)
        for (int x : {40, 41})
            endpoint.mask[y * 100 + x] = 0;
    endpoint.tip.width = 18;
    endpoint.pixel(60, 51, 30);
    endpoint.pixel(61, 50, 30);
    endpoint.pixel(62, 50, 30);
    const auto projected =
        pinchContact(endpoint.d, endpoint.mask, endpoint.tip,
                     distalGeometry(endpoint.d, endpoint.mask, endpoint.tip), &diagnostics);
    require(projected == true && diagnostics.attempts[0].projectedX &&
                std::abs(*diagnostics.attempts[0].projectedX - 42) < 1e-9,
            "Projection onto the inclusive distal-finger edge accepts");
    endpoint.pixel(63, 50, 30);
    require(endpoint.result() == false, "An outward slope projecting beside the finger fails");
}

void firstOutlinePerSideAndBand() {
    const auto addOpening = [](Fixture &f, int y, bool right, float score = 30) {
        for (int up = 0; up <= 3; ++up)
            f.pixel(right ? 60 + up : 39 - up, y - up, score);
    };
    const auto check = [](Fixture &f, PinchContactDiagnostics &diagnostics) {
        return pinchContact(f.d, f.mask, f.tip, distalGeometry(f.d, f.mask, f.tip), &diagnostics);
    };
    PinchContactDiagnostics diagnostics;
    Fixture parallel;
    addOpening(parallel, 55, true);
    require(parallel.result() == true, "The farther outline would otherwise open");
    for (int y = 58; y <= 60; ++y)
        parallel.pixel(60, y, 30);
    require(check(parallel, diagnostics) == false && diagnostics.attempts.size() == 1 &&
                diagnostics.attempts[0].decision == PinchDecision::NoOpening &&
                diagnostics.attempts[0].touch.y == 60,
            "The first eligible contour owns that side even when it never opens");

    Fixture fragment;
    addOpening(fragment, 55, true);
    fragment.pixel(60, 60, 30);
    fragment.pixel(61, 59, 30);
    require(fragment.result() == true, "A two-pixel fragment does not displace a real outline");

    Fixture forward;
    addOpening(forward, 55, true);
    for (int y = 58; y <= 63; ++y)
        forward.pixel(60, y, 30);
    require(check(forward, diagnostics) == false && diagnostics.attempts.size() == 1 &&
                diagnostics.attempts[0].side == 1 &&
                diagnostics.attempts[0].decision == PinchDecision::ForwardShadow,
            "A nearest forward shadow vetoes that side without retrying the farther outline");
    addOpening(forward, 55, false);
    require(forward.result() == true, "A clean outline on the other side can still press");

    Fixture colors;
    for (int y = 58; y <= 63; ++y)
        colors.pixel(60, y, 30);
    addOpening(colors, 55, true, 65);
    require(check(colors, diagnostics) == true && diagnostics.attempts.size() == 2 &&
                diagnostics.attempts[0].floor == constants::cyanFloor &&
                diagnostics.attempts[0].decision == PinchDecision::ForwardShadow &&
                diagnostics.attempts[1].floor == constants::greenFloor &&
                diagnostics.attempts[1].decision == PinchDecision::Accepted,
            "Each brightness band selects its own first outline");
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
    require(f.d.valid[61 * 100 + 50] && f.d.score[61 * 100 + 50] == 5,
            "The original low-contrast line measurement is preserved before recovery");
    std::vector<uint8_t> selected(10000);
    for (int x = 0; x < 100; ++x)
        selected[61 * 100 + x] = 1;
    cleanupClassifiedMasks(f.d, f.mask, PixelRegion({100, 100}, selected));
    require(f.result() != true,
            "The single directional recovery reconnects the forward tail and vetoes the press");
}
void productionRouting() {
    Fixture f;
    FingertipEstimate fingers{f.mask, {f.tip}};
    KeyboardGeometry keyboard{{0.01, 0, 0, 0, 0.01, 0, 0, 0, 1}, {}, 1};
    // Dim side shadows have no outward-opening contour.
    for (int y = 54; y <= 60; ++y)
        for (int x : {37, 38, 39, 60, 61, 62})
            f.pixel(x, y, 10);
    require(detectContacts(f.d, fingers, keyboard, {100, 100})[0].state == ContactState::Released,
            "Dim side shadows alone leave the fingertip released");
    f.wedge();
    require(detectContacts(f.d, fingers, keyboard, {100, 100})[0].state == ContactState::Pressed,
            "Production accepts a qualifying pinch opening");
    require(detectContacts(f.d, fingers, {}, {100, 100})[0].state == ContactState::Released,
            "The existing keyboard eligibility gate remains required");
    auto incomplete = fingers;
    std::fill(incomplete.mask.begin(), incomplete.mask.end(), 0);
    require(detectContacts(f.d, incomplete, keyboard, {100, 100})[0].state == ContactState::Unknown,
            "An eligible fingertip with incomplete distal geometry stays unknown");

    Fixture farTail;
    farTail.wedge(30);
    for (int x = 62; x <= 82; ++x)
        farTail.pixel(x, 59, 30);
    for (int y = 60; y <= 63; ++y)
        farTail.pixel(82, y, 30);
    require(farTail.result() == false, "The measured width includes the distant forward tail");
    const FingertipEstimate wideFingers{farTail.mask, {farTail.tip}};
    const auto capped = detectContacts(farTail.d, wideFingers, keyboard, {100, 100});
    require(capped.size() == 1 && capped[0].tip.width == farTail.tip.width,
            "The width cap preserves the measured fingertip");
    require(capped[0].state == ContactState::Pressed,
            "The smaller shadow search excludes the distant tail");
}
} // namespace
int main() {
    try {
        positiveShapes();
        hoverShapes();
        rowGapAndFrontRules();
        searchBoundsAndProjection();
        firstOutlinePerSideAndBand();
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
