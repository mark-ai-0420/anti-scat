import ExpoModulesCore

public class AntiScatEngineModule: Module {
  public func definition() -> ModuleDefinition {
    Name("AntiScatEngine")
    Events("onBlockEvent")
    AsyncFunction("getStatus") { () -> [String: Any] in
      ["available": false, "vpnRunning": false, "accessibilityEnabled": false,
       "commitmentLocked": false, "commitmentMode": "simple", "settingsGuard": false,
       "reason": "iOS native protection is not implemented; use the simulator."]
    }
    AsyncFunction("drainBlockEvents") { () -> [[String: Any]] in [] }
    AsyncFunction("startVpn") { false }
    AsyncFunction("stopVpn") { false }
    AsyncFunction("isVpnRunning") { false }
    AsyncFunction("isAccessibilityEnabled") { false }
    AsyncFunction("openAccessibilitySettings") { () throws in throw Exception(name: "Unavailable", description: "Android only") }
    AsyncFunction("updateRules") { (_: [String: Any]) throws in throw Exception(name: "Unavailable", description: "Android only") }
    AsyncFunction("setCommitmentLock") { (_: [String: Any], _: String?) throws in throw Exception(name: "Unavailable", description: "Android only") }
  }
}
