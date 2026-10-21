import React from 'react';
import { Switch, Text, View } from 'react-native';
import { Body, Button, Card, colors, Heading, Input, Page, styles } from '../components/ui';
import { useShieldStore } from '../store/useShieldStore';
export default function HomeScreen() {
  const s = useShieldStore();
  const elapsed = s.cleanSince ? Math.max(0, Date.now() - s.cleanSince) : 0;
  const days = Math.floor(elapsed / 86400000);
  return <Page title="A little more peace." subtitle="Your next clean day starts with one choice. Keep gambling sites, ads and redirects out of the way.">
<Card><View style={styles.row}><View style={styles.grow}><Heading>{s.status?.vpnRunning ? 'DNS shield is on' : 'Shield is off'}</Heading><Body>{s.status?.commitmentLocked ? 'Commitment locked' : s.status?.available ? 'Local protection · no account required' : 'Preview mode · native protection unavailable'}</Body></View><Switch accessibilityLabel="DNS shield" value={s.status?.vpnRunning ?? false} disabled={s.busy || !s.status?.available || s.status?.commitmentLocked} onValueChange={() => void s.toggleShield()} trackColor={{
          true: colors.accent,
          false: colors.border
        }} /></View><Body>Android permission is required to start the local VPN. No browsing traffic is sent to an Anti-Scat server.</Body></Card>
<Card><Heading>Two layers. One shield.</Heading><View style={styles.row}><Body>01 · DNS sinkhole</Body><Text style={{
          color: s.status?.vpnRunning ? colors.accent : colors.warning
        }}>{s.status?.vpnRunning ? 'Running' : 'Inactive'}</Text></View><View style={styles.row}><Body>02 · Browser redirect guard</Body><Text style={{
          color: s.status?.accessibilityEnabled ? colors.accent : colors.warning
        }}>{s.status?.accessibilityEnabled ? 'Enabled' : 'Inactive'}</Text></View><Body>Accessibility reads browser address bars and supported WebViews to interrupt blocked links. Enable it yourself in Android settings.</Body><Button secondary label="Open accessibility settings" disabled={!s.status?.available} onPress={() => void s.openAccessibility()} /></Card>
<View style={styles.row}><View style={[styles.card, styles.grow]}><Text style={styles.number}>{days}<Text style={styles.small}> days</Text></Text><Body>Protected streak</Body><Body>{Math.floor(elapsed / 3600000) % 24} hours today</Body></View><View style={[styles.card, styles.grow]}><Text style={styles.number}>₱{Math.floor(elapsed / 86400000 * s.dailyBudget).toLocaleString()}</Text><Body>Estimated saved</Body><Body>Based on your daily budget</Body></View></View>
<Card><Heading>Your daily budget estimate</Heading><Body>This is a personal estimate, not verified money saved. Streak tracks time since the shield was enabled, not abstinence or uninterrupted OS protection.</Body><Input accessibilityLabel="Estimated daily gambling budget in pesos" keyboardType="numeric" value={String(s.dailyBudget)} onChangeText={value => s.setDailyBudget(Number(value))} /></Card>
<Card><Heading>{s.totalBlocked.toLocaleString()} blocks recorded</Heading><Body>{s.sitesBlocked} sites · {s.adsBlocked} ads · {s.redirectsBlocked} redirect interventions</Body><Body>Counts reflect received device events only. Simulator checks never change your statistics.</Body></Card>
<Card><Heading>Recent activity</Heading>{s.activity.length === 0 ? <Body>No blocks recorded yet. Try the Simulator to explore the rules without visiting a site.</Body> : s.activity.slice(0, 8).map(item => <View key={item.id} style={styles.row}><View style={styles.grow}><Text style={{
            color: colors.text
          }}>{item.domain}</Text><Text style={styles.small}>{item.category} · {item.layer}</Text></View><Text style={styles.small}>{new Date(item.time).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit'
          })}</Text></View>)}<Body>Only domains are kept locally. Up to 50 recent events are retained.</Body></Card></Page>;
}
