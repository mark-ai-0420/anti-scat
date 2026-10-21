Pod::Spec.new do |s|
  s.name = 'AntiScatEngine'
  s.version = '1.0.0'
  s.summary = 'Anti-Scat native engine compatibility stub'
  s.description = 'Android protection engine; iOS reports protection unavailable.'
  s.license = { :type => 'MIT' }
  s.author = 'Anti-Scat'
  s.homepage = 'https://github.com/anti-scat/anti-scat'
  s.platform = :ios, '15.1'
  s.source = { :git => 'https://github.com/anti-scat/anti-scat.git' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '**/*.{h,m,mm,swift}'
  s.swift_version = '5.0'
end
