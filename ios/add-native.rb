# 2026-12-16: adds ios/native/*.swift to the Capacitor App target and points the main screen at TMViewController
# (keep-awake, haptics and share for timeathon.com). Run after `npx cap add ios`.
# ruby add-native.rb <App.xcodeproj> <absolute path to ios/native> <Main.storyboard>
require 'xcodeproj'
proj_path, src, sb = ARGV
p = Xcodeproj::Project.open(proj_path)
app = p.targets.find { |t| t.name == 'App' } or abort('no App target')
g = p.main_group.new_group('TMNative', src)
Dir[File.join(src, '*.swift')].sort.each { |f| app.add_file_references([g.new_file(f)]) }
p.save
s = File.read(sb)
abort('storyboard: CAPBridgeViewController not found') unless s.include?('customClass="CAPBridgeViewController"')
s = s.gsub(/customClass="CAPBridgeViewController" customModule="Capacitor"/, 'customClass="TMViewController" customModule="App" customModuleProvider="target"')
s = s.gsub(/customClass="CAPBridgeViewController"(?! customModule)/, 'customClass="TMViewController" customModule="App" customModuleProvider="target"')
File.write(sb, s)
puts 'Timeathon native handler added'
