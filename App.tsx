import React, { useEffect, useState } from 'react';
import { AppState, Pressable, StatusBar, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { addBlockListener } from './modules/anti-scat-engine';
import HomeScreen from './src/screens/HomeScreen';
import BlocklistScreen from './src/screens/BlocklistScreen';
import SimulatorScreen from './src/screens/SimulatorScreen';
import CommitmentScreen from './src/screens/CommitmentScreen';
import { useShieldStore } from './src/store/useShieldStore';
import { colors } from './src/components/ui';
const tabs = [{
  label: 'Shield',
  icon: 'shield-checkmark-outline',
  screen: HomeScreen
}, {
  label: 'Rules',
  icon: 'list-outline',
  screen: BlocklistScreen
}, {
  label: 'Simulator',
  icon: 'flask-outline',
  screen: SimulatorScreen
}, {
  label: 'Commitment',
  icon: 'lock-closed-outline',
  screen: CommitmentScreen
}] as const;
export default function App() {
  const [index, setIndex] = useState(0);
  const hydrated = useShieldStore(s => s.hydrated);
  const error = useShieldStore(s => s.error);
  const refresh = useShieldStore(s => s.refresh);
  useEffect(() => {
    if (!hydrated) return;
    void refresh();
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') void refresh();
    });
    const unsubscribe = addBlockListener(event => useShieldStore.getState().recordBlock(event));
    const timer = setInterval(() => void refresh(), 30000);
    return () => {
      sub.remove();
      unsubscribe();
      clearInterval(timer);
    };
  }, [hydrated, refresh]);
  const Screen = tabs[index].screen;
  return <SafeAreaProvider><SafeAreaView style={local.shell}><StatusBar barStyle="light-content" />{!hydrated ? <View style={local.loading}><Text style={local.label}>Loading your shield…</Text></View> : <><View style={local.content}>{error && <View accessibilityRole="alert" style={local.error}><Text style={{
              color: colors.warning
            }}>{error}</Text><Pressable accessibilityRole="button" accessibilityLabel="Dismiss error" onPress={() => useShieldStore.setState({
              error: null
            })}><Ionicons name="close" color={colors.warning} size={24} /></Pressable></View>}<Screen /></View><View style={local.tabs}>{tabs.map((tab, i) => <Pressable key={tab.label} accessibilityRole="tab" accessibilityState={{
            selected: index === i
          }} onPress={() => setIndex(i)} style={local.tab}><Ionicons name={tab.icon} size={23} color={index === i ? colors.accent : colors.muted} /><Text style={[local.label, {
              color: index === i ? colors.accent : colors.muted
            }]}>{tab.label}</Text></Pressable>)}</View></>}</SafeAreaView></SafeAreaProvider>;
}
const local = StyleSheet.create({
  shell: {
    flex: 1,
    backgroundColor: colors.bg
  },
  content: {
    flex: 1
  },
  tabs: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface
  },
  tab: {
    flex: 1,
    minHeight: 68,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5
  },
  label: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.text
  },
  error: {
    padding: 14,
    backgroundColor: '#392d20',
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12
  },
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center'
  }
});
