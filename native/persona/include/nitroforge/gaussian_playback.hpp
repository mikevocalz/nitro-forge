#pragma once
// Optional native integration. Include GaussianExpo's cpp directory and link
// the same engine instance that loaded and bound this rig.
#include <GaussianEngine/gaussian_engine.h>
#include <nitroforge/persona.hpp>
#include <nitroforge/tracking.hpp>
#include <limits>
#include <utility>

namespace nitroforge::persona {
// Called on the host's serialized render thread, never on an audio callback.
// The host retains the rig and supplies the clock anchor and per-asset mapping.
class GaussianPlayback final {
 public:
  GaussianPlayback(uint32_t rig, GaussianRigInfo info, std::vector<float> neutral)
      : rig_(rig), info_(info), neutral_(std::move(neutral)) {
    if (gaussian_abi_version() != GAUSSIAN_ABI_VERSION)
      throw std::runtime_error("Gaussian engine ABI mismatch");
    if (neutral_.size() != info_.expression_count)
      throw std::invalid_argument("Gaussian rig layout mismatch");
  }

  // Pass &mappedFace.controls from xr::FaceRig. Clip playback time may seek
  // independently from the monotonic XR session clock.
  bool draw(double now, double maximumAge, const TrackingSample* face,
            const Performance* voice, double clipSeconds,
            const std::vector<float>& jointRotations) {
    if (!std::isfinite(now) || now < 0 || now <= last_) return false;
    if (jointRotations.size() != size_t(info_.joint_count) * 3 ||
        !std::all_of(jointRotations.begin(), jointRotations.end(),
                     [](float x) { return std::isfinite(x); }))
      throw std::invalid_argument("Invalid joint rotations");
    TrackingSample audio{now, {}, {}};
    if (voice) {
      try {
        audio.weights = voice->sample(clipSeconds);
        audio.valid.assign(audio.weights.size(), true);
      } catch (const std::out_of_range&) {
        // Outside the clip or in an interpolation gap. Release untracked channels.
      }
    }
    auto controls = selectControls(neutral_, face, audio.weights.empty() ? nullptr : &audio,
                                   now, maximumAge);
    if (gaussian_rig_set_expression(rig_, controls.weights.data(), controls.weights.size()) != GaussianStatus_Ok ||
        gaussian_rig_set_rotations(rig_, jointRotations.data(), jointRotations.size()) != GaussianStatus_Ok)
      throw std::runtime_error("Gaussian rig update failed");
    last_ = now;
    return true;
  }

 private:
  uint32_t rig_;
  GaussianRigInfo info_;
  std::vector<float> neutral_;
  double last_ = -std::numeric_limits<double>::infinity();
};
}
