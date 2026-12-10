#pragma once
#include "Constants.hpp"
#include "ProcessingRegion.hpp"
#include "ShadowMeasurements.hpp"

namespace makeshift::vision {
// 3x3 closing within the print band; false restores frozen directional passes.
// rawDrop is preserved; recovered gaps become valid. Returns whether fingers changed.
bool cleanupClassifiedMasks(ShadowMeasurements &shadows, std::vector<uint8_t> &fingers,
                            const PixelRegion &region,
                            bool closing = constants::morphologicalClosingEnabled);
} // namespace makeshift::vision
