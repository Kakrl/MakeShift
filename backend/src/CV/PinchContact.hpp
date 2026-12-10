#pragma once
#include "ContactGeometry.hpp"

namespace makeshift::vision {
// Distances are analysis-image pixels. Disable pinchContactEnabled for legacy rules.
struct PinchContactSettings {
    double pinchGap = 1.5;
    int searchBack = 10;
    int maximumTraceSteps = 10;
    int minimumContourPixels = 3;
    int projectionRows = 4;
    int directOpeningRows = 1;
    int maximumForward = 2;
    int flatOpeningSteps = 2;
};
enum class PinchDecision { Accepted, ForwardShadow, ProjectionMiss, NoOpening };
struct PinchAttempt {
    int side = 0; // -1 left, +1 right
    double floor = 0;
    Pixel touch, opening;
    bool direct = false;
    std::optional<double> projectedX;
    PinchDecision decision = PinchDecision::NoOpening;
};
struct PinchContactDiagnostics {
    int searchTop = 0;
    std::vector<PinchAttempt> attempts;
};
std::optional<bool> pinchContact(const ShadowMeasurements &measurements,
                                 const std::vector<uint8_t> &fingerMask, const Fingertip &tip,
                                 const ContactGeometry &geometry,
                                 PinchContactDiagnostics *diagnostics = nullptr);
} // namespace makeshift::vision
