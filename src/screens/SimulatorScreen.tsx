import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { evaluateRedirectChain } from '../engine/ruleEngine';
import { Body, Button, Card, colors, Heading, Input, Page, styles } from '../components/ui';
import { useShieldStore } from '../store/useShieldStore';
export default function SimulatorScreen() {
  const s = useShieldStore();
  const [value, setValue] = useState('https://bingoplus.com');
  const urls = value.split('\n').map(line => line.trim()).filter(Boolean);
  const results = evaluateRedirectChain(urls, {
    customDomains: s.customDomains,
    customKeywords: s.customKeywords,
    enabledCategories: s.enabledCategories,
    extraRules: s.remoteRules
  });
  return <Page title="Test the detour." subtitle="Check a link before opening it. See exactly which rule would interrupt a URL or a redirect chain."><Card><Heading>URL or redirect chain</Heading><Body>Enter one URL per line. The checker runs locally as you type. It never fetches a link or follows a live redirect.</Body><Input accessibilityLabel="URLs to test, one per line" multiline numberOfLines={5} style={[styles.input, {
        minHeight: 140,
        textAlignVertical: 'top'
      }]} value={value} onChangeText={setValue} autoCorrect={false} /><View style={styles.row}><View style={styles.grow}><Button secondary label="Try a redirect" onPress={() => setValue('https://example.org/article\nhttps://www.facebook.com/l.php?u=https%3A%2F%2Fbingoplus.com')} /></View><View style={styles.grow}><Button secondary label="Clear" onPress={() => setValue('')} /></View></View></Card>{results.length === 0 ? <Card><Body>Add a URL to see match diagnostics.</Body></Card> : results.map((result, index) => <Card key={`${index}-${result.input}`}><View style={styles.row}><Heading>Hop {index + 1}</Heading><Text style={{
          color: result.blocked ? colors.danger : colors.accent,
          fontWeight: '700'
        }}>{result.blocked ? 'BLOCK' : 'NO MATCH'}</Text></View><Text selectable style={styles.body}>{result.input}</Text><Body>{result.reason}</Body>{result.domain && <Body>Host · {result.domain}</Body>}{result.blocked && <Body>Tier {result.tier} · {result.category} · {result.ruleId}</Body>}{result.chain.length > 1 && <Body>Decoded targets · {result.chain.join(' → ')}</Body>}<Body>{result.blocked ? 'Action: DNS sinkhole for matched domains; redirect intervention for visible URLs when the native guards are active.' : 'No active rule matched. This is not a safety verdict.'}</Body></Card>)}<Body>Simulator results do not prove interception in every browser. Encrypted DNS, unsupported WebViews and Android restrictions can limit protection.</Body></Page>;
}
