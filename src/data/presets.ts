import { getDocs, setDoc, deleteDoc } from 'firebase/firestore';
import { col, ref } from './firestore';
import type { Preset } from '../core/types';

export async function getAllPresets(): Promise<Preset[]> {
  const snap = await getDocs(col('presets'));
  return snap.docs.map(d => d.data() as Preset);
}

export async function addPreset(preset: Preset): Promise<void> {
  await setDoc(ref('presets', preset.id), preset);
}

export async function updatePreset(preset: Preset): Promise<void> {
  await setDoc(ref('presets', preset.id), preset);
}

export async function deletePreset(id: string): Promise<void> {
  await deleteDoc(ref('presets', id));
}
