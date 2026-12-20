import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

export type PhotoResult = { photo: string } | { error: string } | null;

/**
 * Lets the user pick (or take) a square photo, shrunk to a small JPEG so it can
 * be saved with the profile. Returns null if they cancel.
 */
export async function choosePhoto(source: 'library' | 'camera'): Promise<PhotoResult> {
  const permission =
    source === 'camera'
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    return { error: source === 'camera' ? 'Allow camera access in your phone’s settings.' : 'Allow photo access in your phone’s settings.' };
  }
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1 };
  const result =
    source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled || !result.assets[0]) return null;
  try {
    const image = await ImageManipulator.manipulate(result.assets[0].uri).resize({ width: 320 }).renderAsync();
    const saved = await image.saveAsync({ base64: true, compress: 0.6, format: SaveFormat.JPEG });
    if (!saved.base64) return { error: 'Couldn’t read that photo. Try another one.' };
    return { photo: `data:image/jpeg;base64,${saved.base64}` };
  } catch {
    return { error: 'Couldn’t read that photo. Try another one.' };
  }
}
