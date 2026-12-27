require "json"

# Discovery only. The host builds the generated Nitro targets with SwiftPM.
Pod::Spec.new do |s|
  s.name = "NitroForgePersona"
  s.version = JSON.parse(File.read(File.join(__dir__, "package.json")))["version"]
  s.summary = "Nitro Forge persona capture and performance"
  s.homepage = "https://github.com/mikevocalz/nitro-forge"
  s.license = { :type => "MIT" }
  s.authors = "Nitro Forge"
  s.source = { :git => "https://github.com/mikevocalz/nitro-forge.git", :tag => "v#{s.version}" }
  s.ios.deployment_target = "16.0"
end
