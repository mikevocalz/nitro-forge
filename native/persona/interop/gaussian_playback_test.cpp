// Exercise the real Forge timeline and selector against the GaussianExpo ABI.
// Recording functions replace the GPU runtime for this host-only test.
#include <nitroforge/gaussian_playback.hpp>
#include <cassert>
using namespace nitroforge::persona;

static std::vector<float> expression;
static std::vector<float> rotations;
extern "C" uint32_t gaussian_abi_version() { return GAUSSIAN_ABI_VERSION; }
extern "C" GaussianStatus gaussian_rig_set_expression(uint32_t rig, const float* data, size_t size) {
  assert(rig == 42);
  expression.assign(data, data + size);
  return GaussianStatus_Ok;
}
extern "C" GaussianStatus gaussian_rig_set_rotations(uint32_t rig, const float* data, size_t size) {
  assert(rig == 42);
  rotations.assign(data, data + size);
  return GaussianStatus_Ok;
}
int main() {
  GaussianPlayback renderer(42, {0, 2, 1}, {0, 0});
  Performance voice({2, 2, {1,0,0,1}, {0,0}, {-1,-1}, {1,1}}, 8, 0.2);
  voice.append({0, {1,0}});
  voice.append({0.1, {0,1}});
  TrackingSample face{9.99, {0,1}, {true,false}};
  assert(renderer.draw(10, 0.1, &face, &voice, 0.05, {0,0,1}));
  assert(expression[0] == 0 && expression[1] == 0.5f && rotations[2] == 1);
  assert(!renderer.draw(10, 0.1, nullptr, nullptr, 0, {}));
  assert(renderer.draw(11, 0.1, &face, &voice, 0, {0,0,0}));
  assert(expression[0] == 1 && expression[1] == 0);
  assert(renderer.draw(12, 0.1, &face, &voice, 1, {0,0,0}));
  assert(expression[0] == 0 && expression[1] == 0);
}
