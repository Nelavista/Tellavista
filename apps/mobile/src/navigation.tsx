/**
 * Route → screen, and the tab bar.
 *
 * Every screen reads navigation from `useNav()` (src/ui.tsx). The older screens
 * still take a `navigate` prop; both reach the same stack.
 */
import type { MeOut } from '@nelavista/api-client';
import { colors, spacing } from '@nelavista/design-tokens';
import * as React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Route } from './lib/deepLink';
import { TABS, type Tab } from './lib/router';
import { AcademiaHome, AskScreen, CbtScreen, MaterialScreen, MaterialsScreen } from './screens/Academia';
import { AdaptivePracticeScreen, CbtHistoryScreen, CourseScreen, TopicScreen } from './screens/AcademiaMore';
import { CampusMapScreen, CampusScreen } from './screens/Campus';
import { DiscoverDetailScreen, DiscoverMineScreen, DiscoverScreen } from './screens/Discover';
import { GigScreen, GigsMineScreen, GigsScreen } from './screens/Gigs';
import { Home } from './screens/Home';
import { Lab, LanguageProfile } from './screens/Lab';
import { LessonScreen, PathScreen, PracticeScreen, SkillDetail, Skills } from './screens/Learning';
import { ChangePasswordScreen, ConsentsScreen, MeScreen, ProfileScreen, PushDevicesScreen } from './screens/Me';
import { Earnings } from './screens/Money';
import { OnboardingScreen } from './screens/Onboarding';
import { Opportunities, OpportunityScreen } from './screens/Opportunities';
import { ApplicationsScreen, EligibilityScreen, MatchesScreen } from './screens/OpportunitiesMore';
import { AssessmentScreen, Transcript, Verification } from './screens/Proof';
import { Notifications, Settings } from './screens/Settings';
import { AttemptReviewScreen, MyLearningScreen, PracticalListScreen, PracticalTaskScreen } from './screens/SkillsMore';
import { TalentScreen } from './screens/Talent';
import { AssignmentScreen, Work } from './screens/Work';
import { MessagesScreen, QualityScreen, SubmissionsScreen } from './screens/WorkMore';
import { shape, styles as uiStyles } from './ui';

export function RouteView({
  route,
  me,
  navigate,
  onSignedOut,
  onMeChanged,
}: {
  route: Route;
  me: MeOut;
  navigate: (route: Route) => void;
  onSignedOut: () => void;
  onMeChanged: () => void;
}): JSX.Element {
  switch (route.name) {
    // Home
    case 'home':
      return <Home me={me} navigate={navigate} />;
    case 'notifications':
      return <Notifications navigate={navigate} />;

    // Academia
    case 'academia':
      return <AcademiaHome navigate={navigate} />;
    case 'materials':
      return <MaterialsScreen navigate={navigate} />;
    case 'material':
      return <MaterialScreen id={route.id} navigate={navigate} />;
    case 'ask':
      return <AskScreen navigate={navigate} />;
    case 'cbt':
      return <CbtScreen navigate={navigate} />;
    case 'cbt-history':
      return <CbtHistoryScreen />;
    case 'cbt-adaptive':
      return <AdaptivePracticeScreen courseId={route.courseId} />;
    case 'course':
      return <CourseScreen code={route.code} />;
    case 'topic':
      return <TopicScreen id={route.id} />;
    case 'campus':
      return <CampusScreen />;
    case 'campus-map':
      return <CampusMapScreen universityId={route.universityId} />;

    // Skills
    case 'skills':
      return <Skills navigate={navigate} />;
    case 'my-learning':
      return <MyLearningScreen />;
    case 'lab':
      return <Lab navigate={navigate} />;
    case 'languages':
      return <LanguageProfile navigate={navigate} />;
    case 'skill':
      return <SkillDetail slug={route.slug} navigate={navigate} />;
    case 'path':
      return <PathScreen slug={route.slug} navigate={navigate} />;
    case 'lesson':
      return <LessonScreen slug={route.slug} navigate={navigate} />;
    case 'practice':
      return <PracticeScreen templateId={route.id} navigate={navigate} />;
    case 'verification':
      return <Verification navigate={navigate} />;
    case 'assessment':
      return <AssessmentScreen slug={route.slug} navigate={navigate} />;
    case 'attempt-review':
      return <AttemptReviewScreen id={route.id} />;
    case 'practical':
      return <PracticalListScreen />;
    case 'practical-task':
      return <PracticalTaskScreen slug={route.slug} />;
    case 'transcript':
      return <Transcript navigate={navigate} />;

    // Work
    case 'opportunities':
      return <Opportunities navigate={navigate} />;
    case 'opportunity':
      return <OpportunityScreen slug={route.slug} navigate={navigate} />;
    case 'matches':
      return <MatchesScreen />;
    case 'eligibility':
      return <EligibilityScreen />;
    case 'applications':
      return <ApplicationsScreen />;
    case 'discover':
      return <DiscoverScreen category={route.category} />;
    case 'discover-detail':
      return <DiscoverDetailScreen slug={route.slug} />;
    case 'discover-mine':
      return <DiscoverMineScreen initialTab={route.tab} />;
    case 'gigs':
      return <GigsScreen />;
    case 'gig':
      return <GigScreen slug={route.slug} />;
    case 'gigs-mine':
      return <GigsMineScreen />;
    case 'work':
      return <Work navigate={navigate} />;
    case 'assignment':
      return <AssignmentScreen id={route.id} navigate={navigate} />;
    case 'messages':
      return <MessagesScreen assignmentId={route.assignmentId} />;
    case 'submissions':
      return <SubmissionsScreen />;
    case 'quality':
      return <QualityScreen />;
    case 'earnings':
      return <Earnings navigate={navigate} />;

    // Me
    case 'me':
      return <MeScreen me={me} />;
    case 'settings':
      return <Settings me={me} navigate={navigate} onSignedOut={onSignedOut} />;
    case 'profile':
      return <ProfileScreen />;
    case 'change-password':
      return <ChangePasswordScreen />;
    case 'consents':
      return <ConsentsScreen />;
    case 'push-devices':
      return <PushDevicesScreen />;
    case 'talent':
      return <TalentScreen navigate={navigate} />;
    case 'onboarding':
      return <OnboardingScreen onDone={onMeChanged} />;
  }
}

/**
 * Floating pill tab bar (UI-PRINCIPLES §6): detached from the screen edges, the
 * active tab is an inverted pill, inactive tabs stay low-contrast. Screens leave
 * `shape.tabBarClearance` of space under their content so it never covers a row.
 */
export function TabBar({ active, onSelect }: { active: Tab; onSelect: (tab: Tab) => void }): JSX.Element {
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: Math.max(insets.bottom, spacing.md) }]}>
      <View accessibilityRole="tablist" style={[styles.bar, uiStyles.floating]}>
        {TABS.map((item) => {
          const selected = item.tab === active;
          return (
            <Pressable
              accessibilityLabel={item.label}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              key={item.tab}
              onPress={() => onSelect(item.tab)}
              style={({ pressed }) => [styles.tab, selected ? styles.tabOn : null, pressed ? uiStyles.pressed : null]}
            >
              <Text numberOfLines={1} style={[styles.label, selected ? styles.labelOn : null]}>
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: spacing.lg, right: spacing.lg },
  bar: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceRaised,
    borderRadius: shape.pill,
    padding: 6,
    gap: 4,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
    borderRadius: shape.pill,
  },
  tabOn: { backgroundColor: colors.text },
  label: { color: colors.textMuted, fontSize: 12, fontWeight: '400' },
  labelOn: { color: colors.bg, fontWeight: '700' },
});
