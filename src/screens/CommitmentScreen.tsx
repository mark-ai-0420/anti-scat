import React, { useState } from 'react';
import { Body, Button, Card, Heading, Input, Page } from '../components/ui';
import { useShieldStore } from '../store/useShieldStore';
export default function CommitmentScreen() {
  const s = useShieldStore();
  const [pin, setPin] = useState('');
  const [confirm, setConfirm] = useState('');
  const [unlockPin, setUnlockPin] = useState('');
  const locked = s.status?.commitmentLocked ?? false;
  const until = s.status?.commitmentUntil;
  return <Page title="Make room for resolve." subtitle="Choose a little friction for the moments when willpower feels far away."><Card><Heading>{locked ? 'Commitment is locked' : 'Simple toggle'}</Heading><Body>{locked ? 'Shield shutdown and rule changes are blocked by the native engine.' : 'You can turn protection on and off freely. Enable the shield before starting a strict commitment.'}</Body>{locked && <Body>{s.status?.commitmentMode === 'pin' ? 'Accountability PIN required to unlock.' : `Cooldown ends ${until ? new Date(until).toLocaleString() : 'at the saved native expiry'}.`}</Body>}<Body>Commitment is a voluntary support tool. Android can still revoke permissions or remove the app. Settings guard may intervene on this app’s force-stop and uninstall screens when Accessibility is enabled.</Body></Card>
{!locked ? <><Card><Heading>Strict cooldown</Heading><Body>Keep the shield and current rules fixed for a set time. There is no early unlock through this app.</Body><Button label="Commit for 24 hours" disabled={s.busy || !s.status?.vpnRunning} onPress={() => void s.lock('cooldown', Date.now() + 86400000)} /><Button secondary label="Commit for 7 days" disabled={s.busy || !s.status?.vpnRunning} onPress={() => void s.lock('cooldown', Date.now() + 7 * 86400000)} /></Card><Card><Heading>Accountability partner PIN</Heading><Body>Ask someone you trust to choose a PIN of at least 6 digits. They should keep a recovery copy: the app cannot reveal or reset it. Only a salted verifier is saved by the native engine.</Body><Input accessibilityLabel="New accountability PIN" placeholder="Partner PIN (6 or more digits)" secureTextEntry keyboardType="number-pad" value={pin} onChangeText={setPin} /><Input accessibilityLabel="Confirm accountability PIN" placeholder="Confirm PIN" secureTextEntry keyboardType="number-pad" value={confirm} onChangeText={setConfirm} /><Button label="Lock with partner PIN" disabled={s.busy || !s.status?.vpnRunning || !/^\d{6,}$/.test(pin) || pin !== confirm} onPress={() => {
          void s.lock('pin', undefined, pin);
          setPin('');
          setConfirm('');
        }} /></Card></> : <Card><Heading>Unlock commitment</Heading>{s.status?.commitmentMode === 'pin' ? <><Input accessibilityLabel="Accountability PIN to unlock" placeholder="Ask your partner for the PIN" secureTextEntry keyboardType="number-pad" value={unlockPin} onChangeText={setUnlockPin} /><Button label="Unlock with PIN" disabled={s.busy || !unlockPin} onPress={() => {
          void s.unlock(unlockPin);
          setUnlockPin('');
        }} /></> : <><Body>When the cooldown has ended, refresh to unlock and return to simple mode.</Body><Button secondary label="Refresh cooldown status" disabled={s.busy} onPress={() => void s.refresh()} /></>}</Card>}
<Card><Heading>Privacy & practical limits</Heading><Body>Rules, estimates and a short domain-only activity log stay on your device. DNS queries for allowed domains go to the configured public resolver. No account or analytics service is used.</Body><Body>Use a custom Android build for protection. Web, Expo Go and iOS support rule testing only. Private DNS, encrypted DNS and browser changes may bypass the guards. This app does not replace financial or professional support.</Body></Card></Page>;
}
