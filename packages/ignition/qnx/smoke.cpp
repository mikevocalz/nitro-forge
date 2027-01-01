#include <NitroForgeV1/ForgeRustSession.hpp>
#include <iostream>
#include <stdexcept>

int main() {
  using nitroforge::native::ForgeRustSession;
  for (auto kind : {"quill", "tally", "pitch", "folio", "prism"}) {
    try {
      auto original = ForgeRustSession::open(kind);
      const auto before = original->apply("describe").dataJson;
      const auto bytes = original->snapshot();
      original->close();
      auto reopened = ForgeRustSession::open(kind);
      reopened->restore(bytes);
      if (before.empty() || before != reopened->apply("describe").dataJson) {
        throw std::runtime_error("snapshot round trip changed document");
      }
      reopened->close();
      std::cout << kind << " PASS\n";
    } catch (const std::exception& error) {
      std::cerr << kind << " FAIL " << error.what() << '\n';
      return 1;
    }
  }
}
