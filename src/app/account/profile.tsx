import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActionSheetIOS, Alert, Platform, Pressable, Text, View } from 'react-native';

import { AuthField, PrimaryButton, isEmail } from '@/components/auth/auth-ui';
import { Avatar } from '@/components/avatar';
import { Banner, SetupScreen } from '@/components/setup/setup-ui';
import { useSignedIn } from '@/features/auth/auth-provider';
import { choosePhoto } from '@/features/auth/photo';
import { makeStyles } from '@/theme/theme';

/** Edit the photo, name and email on the account. */
export default function ProfileSettingsScreen() {
  const styles = useStyles();
  const { user, profile, updateAccount, updateProfile } = useSignedIn();
  const [name, setName] = useState(profile.name || user.name);
  const [email, setEmail] = useState(user.email);
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const nameError = submitted && !name.trim() ? 'Enter your name.' : undefined;
  const emailError = submitted && !isEmail(email) ? 'Enter a valid email address.' : undefined;

  const pick = async (source: 'library' | 'camera') => {
    setError(null);
    const result = await choosePhoto(source);
    if (!result) return;
    if ('error' in result) return setError(result.error);
    updateProfile((p) => ({ ...p, photo: result.photo }));
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };

  const removePhoto = () => updateProfile((p) => ({ ...p, photo: null }));

  const openPhotoMenu = () => {
    const options = ['Choose from library', 'Take a photo', ...(profile.photo ? ['Remove photo'] : []), 'Cancel'];
    const run = (i: number) => {
      if (i === 0) pick('library');
      else if (i === 1) pick('camera');
      else if (i === 2 && profile.photo) removePhoto();
    };
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        { options, cancelButtonIndex: options.length - 1, destructiveButtonIndex: profile.photo ? 2 : undefined },
        run,
      );
    } else {
      Alert.alert('Profile photo', undefined, [
        { text: 'Choose from library', onPress: () => run(0) },
        { text: 'Take a photo', onPress: () => run(1) },
        ...(profile.photo ? [{ text: 'Remove photo', style: 'destructive' as const, onPress: () => run(2) }] : []),
        { text: 'Cancel', style: 'cancel' },
      ]);
    }
  };

  const save = async () => {
    setSubmitted(true);
    setError(null);
    if (!name.trim() || !isEmail(email)) return;
    setBusy(true);
    const result = await updateAccount({ name, email });
    setBusy(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    updateProfile((p) => ({ ...p, name: name.trim() }));
    if (result.notice) setNotice(result.notice);
    else router.back();
  };

  return (
    <SetupScreen
      eyebrow="Settings"
      title="Profile"
      subtitle="Your photo, how Nemo greets you, and the email you sign in with."
      bottom={<PrimaryButton label={busy ? 'Saving…' : 'Save changes'} onPress={save} disabled={busy} />}>
      <View style={styles.photoRow}>
        <Pressable
          onPress={openPhotoMenu}
          accessibilityRole="button"
          accessibilityLabel={profile.photo ? 'Change profile photo' : 'Add profile photo'}
          style={({ pressed }) => pressed && styles.pressed}>
          <Avatar name={name || user.name} photo={profile.photo} size={96} />
          <View style={styles.cameraBadge}>
            <Text style={styles.cameraIcon}>📷</Text>
          </View>
        </Pressable>
        <Pressable onPress={openPhotoMenu} accessibilityRole="button" hitSlop={8}>
          <Text style={styles.photoLink}>{profile.photo ? 'Change photo' : 'Add a photo'}</Text>
        </Pressable>
      </View>

      {!!error && <Banner tone="error" text={error} />}
      {!!notice && <Banner tone="success" text={notice} />}
      <AuthField label="Name" value={name} onChangeText={setName} autoComplete="name" error={nameError} />
      <AuthField
        label="Email"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        error={emailError}
      />
    </SetupScreen>
  );
}

const useStyles = makeStyles((c) => ({
  photoRow: { alignItems: 'center', gap: 10 },
  pressed: { opacity: 0.75 },
  cameraBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: c.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: c.bg,
  },
  cameraIcon: { fontSize: 16 },
  photoLink: { color: c.text, fontSize: 15, fontWeight: '700' },
}));
