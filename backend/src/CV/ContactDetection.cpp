#include "ContactDetection.hpp"
#include "Constants.hpp"
#include "ContactGeometry.hpp"
#include "PinchContact.hpp"
#include <algorithm>

namespace makeshift::vision {
std::vector<Contact> detectContacts(const ShadowMeasurements &shadows,
                                    const FingertipEstimate &fingers,
                                    const std::optional<KeyboardGeometry> &geometry,
                                    cv::Size native) {
    std::vector<Contact> contacts;
    contacts.reserve(fingers.candidates.size());
    const double scaleX = double(native.width) / shadows.width;
    for (const auto &tip : fingers.candidates) {
        Contact contact{tip, ContactState::Released};
        const Point nativeTip{double(tip.x) * native.width / shadows.width,
                              double(tip.y) * native.height / shadows.height};
        if (geometry && geometry->withinHomography(nativeTip)) {
            const auto distal = distalGeometry(shadows, fingers.mask, tip);
            auto shadowTip = tip;
            const int shaftY = std::max(0, tip.y - constants::shaftHeight);
            const Point nativeShaft{nativeTip.x, double(shaftY) * native.height / shadows.height};
            if (const auto keyWidth = geometry->whiteKeyWidthAt(nativeShaft)) {
                const double limit = constants::contactWidthKeyFraction * *keyWidth / scaleX;
                if (tip.width > limit)
                    shadowTip.width = std::max(1, int(limit));
            }
            const auto pinch = pinchContact(shadows, fingers.mask, shadowTip, distal);
            contact.state = pinch == true       ? ContactState::Pressed
                            : pinch.has_value() ? ContactState::Released
                                                : ContactState::Unknown;
        }
        contacts.push_back(contact);
    }
    return contacts;
}
} // namespace makeshift::vision
