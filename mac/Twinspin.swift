import AppKit
import Security

// A separate Keychain item protects the app bundle's private data directory.
func vaultKey(create: Bool) throws -> Data {
    let query: [String:Any] = [kSecClass as String:kSecClassGenericPassword,
        kSecAttrService as String:"io.github.raghav2005.twinspin",
        kSecAttrAccount as String:"library-v1"]
    var read = query
    read[kSecReturnData as String] = true
    var result: CFTypeRef?
    let status = SecItemCopyMatching(read as CFDictionary, &result)
    if status == errSecSuccess, let key = result as? Data, key.count == 32 { return key }
    guard status == errSecItemNotFound && create else {throw NSError(domain:NSOSStatusErrorDomain,code:Int(status))}
    var bytes = [UInt8](repeating:0,count:32)
    guard SecRandomCopyBytes(kSecRandomDefault,32,&bytes) == errSecSuccess else {throw CocoaError(.fileWriteUnknown)}
    var insert = query
    let key = Data(bytes)
    insert[kSecValueData as String] = key
    let added = SecItemAdd(insert as CFDictionary,nil)
    guard added == errSecSuccess else {throw NSError(domain:NSOSStatusErrorDomain,code:Int(added))}
    return key
}

final class Delegate: NSObject, NSApplicationDelegate {
    let bar = NSStatusBar.system.statusItem(withLength:NSStatusItem.variableLength)
    let child = Process(), input = Pipe(), output = Pipe()
    let detail = NSMenuItem(title:"Starting…",action:nil,keyEquivalent:"")
    var pending = "", closing = false
    func applicationDidFinishLaunching(_ notification: Notification) {
        bar.button?.title = "♫ Twinspin"
        let menu = NSMenu()
        menu.addItem(detail)
        for (title,action) in [("Open Twinspin",#selector(openPage)),("Pair browser",#selector(pair)),("Run Main schedule",#selector(runNow)),("Quit Twinspin",#selector(quit))] {
            let item = menu.addItem(withTitle:title,action:action,keyEquivalent:"")
            item.target = self
        }
        bar.menu = menu
        do {
            let home = FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Library/Application Support/Twinspin Local")
            let key = try vaultKey(create:!FileManager.default.fileExists(atPath:home.appendingPathComponent("twinspin-local/state.enc").path))
            let root = Bundle.main.resourceURL!
            child.executableURL = root.appendingPathComponent("node")
            child.arguments = [root.appendingPathComponent("runtime/cli.js").path,"desktop"]
            child.environment = ["HOME":NSHomeDirectory(),"TWINSPIN_HOME":home.path,"PATH":"/usr/bin:/bin"]
            child.standardInput = input
            child.standardOutput = output
            output.fileHandleForReading.readabilityHandler = { [weak self] handle in
                let data = handle.availableData
                if data.isEmpty { handle.readabilityHandler = nil; return }
                if let line = String(data:data,encoding:.utf8) {
                    DispatchQueue.main.async { self?.receive(line) }
                }
            }
            child.terminationHandler = { [weak self] _ in DispatchQueue.main.async {
                if let app = self, !app.closing { app.alert("Worker stopped. Close other Twinspin installations and check port 4783.") }
            }}
            try child.run()
            send(key.base64EncodedString())
        } catch { alert("Could not open Twinspin. Check Keychain access and the app bundle. " + error.localizedDescription) }
    }
    func send(_ value:String) {
        if child.isRunning { try? input.fileHandleForWriting.write(contentsOf: Data((value+"\n").utf8)) }
    }
    func receive(_ part:String) {
        pending += part
        while let n = pending.firstIndex(of:"\n") {
            let line=String(pending[..<n]);pending.removeSubrange(...n)
            if line.hasPrefix("Twinspin Local:") { openPage() }
            if line.hasPrefix("Status ") { detail.title=String(line.dropFirst(7)) }
            if line.hasPrefix("Pairing code") { alert(line) }
        }
    }
    func alert(_ text:String) {
        let alert=NSAlert(); alert.messageText="Twinspin";alert.informativeText=text
        NSApp.activate(ignoringOtherApps:true);alert.runModal()
    }
    @objc func openPage(){ NSWorkspace.shared.open(URL(string:"http://127.0.0.1:4783/")!) }
    @objc func pair(){ send("pair") }
    @objc func runNow(){ send("run") }
    @objc func quit(){ NSApp.terminate(nil) }
    func applicationWillTerminate(_ notification: Notification){closing=true;if child.isRunning {child.terminate()} }
}
let app = NSApplication.shared
let delegate = Delegate()
app.delegate=delegate
app.setActivationPolicy(.accessory)
app.run()
