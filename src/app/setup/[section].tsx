import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { Text } from 'react-native';

import { PrimaryButton } from '@/components/auth/auth-ui';
import { SECTION_FORMS, SECTION_REQUIREMENTS } from '@/components/setup/section-forms';
import { SetupScreen } from '@/components/setup/setup-ui';
import { useSignedIn } from '@/features/auth/auth-provider';
import {
  SECTIONS,
  isSectionId,
  isSectionValid,
  nextIncompleteSection,
  type FinancialProfile,
} from '@/features/finance/profile';
import { SETUP_HUB, sectionHref } from '@/features/finance/routes';
import { makeStyles } from '@/theme/theme';

const TITLES = {
  about: { title: 'About you', subtitle: 'The basics, so Nemo can tailor its advice.' },
  income: { title: 'Your income', subtitle: 'What comes in, where from, and how often.' },
  expenses: { title: 'Monthly expenses', subtitle: 'Where your money usually goes each month.' },
  commitments: { title: 'Savings & debt', subtitle: 'What you’ve put aside and what you owe.' },
  goals: { title: 'Your goals', subtitle: 'What would you like Nemo to help you with?' },
} as const;

/** One section of the financial profile. Answers save as you type. */
export default function SectionScreen() {
  const styles = useStyles();
  const { section } = useLocalSearchParams<{ section: string }>();
  const { profile, updateProfile } = useSignedIn();
  if (!isSectionId(section)) return <Redirect href={SETUP_HUB} />;

  const Form = SECTION_FORMS[section];
  const valid = isSectionValid(profile, section);
  const index = SECTIONS.findIndex((s) => s.id === section);
  const update = (patch: Partial<FinancialProfile>) => updateProfile((p) => ({ ...p, ...patch }));

  const onSave = () => {
    const saved: FinancialProfile = {
      ...profile,
      completedSections: [...new Set([...profile.completedSections, section])],
    };
    updateProfile(() => saved);
    if (profile.completedAt) {
      router.back(); // editing a finished profile: return to where we came from
      return;
    }
    const next = nextIncompleteSection(saved);
    router.replace(next ? sectionHref(next) : '/setup/summary');
  };

  return (
    <SetupScreen
      eyebrow={`Section ${index + 1} of ${SECTIONS.length}`}
      title={TITLES[section].title}
      subtitle={TITLES[section].subtitle}
      bottom={
        <>
          {!valid && !!SECTION_REQUIREMENTS[section] && (
            <Text style={styles.requirement}>{SECTION_REQUIREMENTS[section]}</Text>
          )}
          <PrimaryButton label={profile.completedAt ? 'Save' : 'Save and continue'} onPress={onSave} disabled={!valid} />
        </>
      }>
      <Form profile={profile} update={update} />
    </SetupScreen>
  );
}

const useStyles = makeStyles((c) => ({
  requirement: { color: c.muted, fontSize: 13, textAlign: 'center' },
}));
