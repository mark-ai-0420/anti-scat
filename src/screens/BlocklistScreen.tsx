import React, { useState } from 'react';
import { Switch, Text, View } from 'react-native';
import { Body, Button, Card, colors, Heading, Input, Page, styles } from '../components/ui';
import { DEFAULT_RULES, useShieldStore } from '../store/useShieldStore';
import type { RuleCategory } from '../data/defaultBlocklist';
const categories: Array<{
  key: RuleCategory;
  title: string;
  description: string;
}> = [{
  key: 'operators',
  title: 'Philippine operators',
  description: 'PH casinos, offshore operators and known mirrors.'
}, {
  key: 'providers',
  title: 'Game providers',
  description: 'Slot engines and casino CDNs, including JILI and PG Soft.'
}, {
  key: 'ads',
  title: 'Ads & pop-unders',
  description: 'Ad networks and suspicious gambling redirect patterns.'
}];
export default function BlocklistScreen() {
  const s = useShieldStore();
  const [domain, setDomain] = useState('');
  const [keyword, setKeyword] = useState('');
  const [url, setUrl] = useState('');
  const fixed = s.status?.commitmentLocked ?? false;
  return <Page title="Close the back doors." subtitle="Three layers of rules catch operators, game infrastructure and the redirects that lead there.">{fixed && <Body warning>Commitment is locked. All rule changes are paused until you unlock it.</Body>}{categories.map(category => {
      const rules = [...DEFAULT_RULES, ...s.remoteRules].filter(rule => rule.category === category.key);
      return <Card key={category.key}><View style={styles.row}><View style={styles.grow}><Heading>{category.title}</Heading><Body>{category.description}</Body></View><Switch accessibilityLabel={category.title} disabled={fixed || s.busy} value={s.enabledCategories[category.key] !== false} onValueChange={enabled => void s.setCategory(category.key, enabled)} trackColor={{
            true: colors.accent,
            false: colors.border
          }} /></View><Body>{rules.length} rule groups · {rules.reduce((sum, rule) => sum + rule.domains.length, 0)} domains</Body>{rules.map(rule => <View key={rule.id} style={{
          gap: 3
        }}><Text style={{
            color: colors.text,
            fontWeight: '600'
          }}>{rule.label}</Text><Text style={styles.small}>{rule.domains.join(' · ')}</Text></View>)}</Card>;
    })}
<Card><Heading>Your custom domains</Heading><Body>Block a domain and all of its subdomains. Enter a hostname only.</Body><Input accessibilityLabel="Custom blocked domain" placeholder="example.com" value={domain} onChangeText={setDomain} editable={!fixed} autoCorrect={false} /><Button label="Add domain" disabled={fixed || !domain.trim() || s.busy} onPress={() => {
        void s.addDomain(domain);
        setDomain('');
      }} />{s.customDomains.length === 0 ? <Body>No custom domains yet.</Body> : s.customDomains.map(item => <View key={item} style={styles.row}><Text style={[styles.body, styles.grow]}>{item}</Text><Button label="Remove" secondary disabled={fixed || s.busy} onPress={() => void s.removeDomain(item)} /></View>)}</Card>
<Card><Heading>Custom URL keywords</Heading><Body>Use a specific gambling marker. Broad keywords can block unrelated pages.</Body><Input accessibilityLabel="Custom blocked URL keyword" value={keyword} onChangeText={setKeyword} editable={!fixed} placeholder="specific-bonus-marker" /><Button label="Add keyword" disabled={fixed || s.busy || keyword.trim().length < 3} onPress={() => {
        void s.addKeyword(keyword);
        setKeyword('');
      }} />{s.customKeywords.map(item => <View key={item} style={styles.row}><Text style={[styles.body, styles.grow]}>{item}</Text><Button secondary label="Remove" disabled={fixed || s.busy} onPress={() => void s.removeKeyword(item)} /></View>)}</Card>
<Card><Heading>Sync a GitHub blocklist</Heading><Body>Use a trusted raw.githubusercontent.com JSON file. Imported lists add validated domain rules; they do not replace the built-in rules.</Body><Input accessibilityLabel="GitHub raw blocklist URL" value={url} onChangeText={setUrl} placeholder="https://raw.githubusercontent.com/…" autoCorrect={false} editable={!fixed} /><Button label={s.busy ? 'Syncing…' : 'Fetch & merge rules'} disabled={fixed || s.busy || !url.trim()} onPress={() => void s.syncRemote(url)} /><Body>{s.remoteRules.length} remote groups saved on this device.</Body></Card></Page>;
}
