import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react';
import type {
  AppPreferences,
  BackupScope,
  Birthday,
  BsDate,
  CustomReminder,
  Holiday,
  UpcomingBirthday,
} from '../types/calendar';
import { triggerHapticLight } from '../utils/haptics';
import type { OverlayKey, OverlayState } from '../utils/navigationStack';

export type PickerMode =
  | 'none'
  | 'calendarMonth'
  | 'calendarYear'
  | 'holidayYear'
  | 'holidayMonth'
  | 'yearlyYear';

export interface UseOverlayStateParams {
  preferencesRef: MutableRefObject<AppPreferences>;
  birthdaysRef: MutableRefObject<Birthday[]>;
  interactive?: boolean;
}

export function useOverlayState({
  preferencesRef,
  birthdaysRef,
  interactive = true,
}: UseOverlayStateParams) {
  const interactiveRef = useRef(interactive);
  interactiveRef.current = interactive;
  const [actionMenuOpen, setActionMenuOpen] = useState(false);
  const [tabShortcutMenuOpen, setTabShortcutMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [dateConverterOpen, setDateConverterOpen] = useState(false);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [reminderDetailOpen, setReminderDetailOpen] = useState(false);
  const [pickerMode, setPickerMode] = useState<PickerMode>('none');

  const [selectedProfileBirthdayId, setSelectedProfileBirthdayId] = useState<string | null>(null);
  const [importContactsOpen, setImportContactsOpen] = useState(false);
  const [conflictsModalOpen, setConflictsModalOpen] = useState(false);
  const [linkContactTarget, setLinkContactTarget] = useState<Birthday | null>(null);

  const [birthdayModalOpen, setBirthdayModalOpen] = useState(false);
  const [editingBirthday, setEditingBirthday] = useState<Birthday | null>(null);
  const [birthdayInitialDate, setBirthdayInitialDate] = useState<BsDate | null>(null);

  const [reminderModalOpen, setReminderModalOpen] = useState(false);
  const [editingReminder, setEditingReminder] = useState<CustomReminder | null>(null);
  const [reminderInitialDate, setReminderInitialDate] = useState<BsDate | null>(null);

  const [holidayModalOpen, setHolidayModalOpen] = useState(false);
  const [editingHoliday, setEditingHoliday] = useState<Holiday | null>(null);
  const [holidayInitialDate, setHolidayInitialDate] = useState<BsDate | null>(null);

  const [creationSheetOpen, setCreationSheetOpen] = useState(false);
  const [creationInitialDate, setCreationInitialDate] = useState<BsDate | null>(null);

  const [backupOpen, setBackupOpen] = useState(false);
  const [backupInitialScope, setBackupInitialScope] = useState<BackupScope>('full');

  const pickerSheetOpen = pickerMode !== 'none';
  const contactProfileOpen = selectedProfileBirthdayId !== null;
  const linkContactOpen = linkContactTarget !== null;

  const overlaysRef = useRef<OverlayState>({
    actionMenuOpen,
    tabShortcutMenuOpen,
    searchOpen,
    dateConverterOpen,
    creationSheetOpen,
    backupOpen,
    holidayModalOpen,
    birthdayModalOpen,
    reminderModalOpen,
    contactProfileOpen,
    importContactsOpen,
    conflictsModalOpen,
    linkContactOpen,
    pickerSheetOpen,
    reminderDetailOpen,
    mobileSheetOpen,
  });

  overlaysRef.current = {
    actionMenuOpen,
    tabShortcutMenuOpen,
    searchOpen,
    dateConverterOpen,
    creationSheetOpen,
    backupOpen,
    holidayModalOpen,
    birthdayModalOpen,
    reminderModalOpen,
    contactProfileOpen,
    importContactsOpen,
    conflictsModalOpen,
    linkContactOpen,
    pickerSheetOpen,
    reminderDetailOpen,
    mobileSheetOpen,
  };

  // BottomNav hides on full modals/sheets/keyboard, NOT on its own anchored morph menu or shortcut popover.
  const anyOverlayOpen =
    searchOpen ||
    dateConverterOpen ||
    creationSheetOpen ||
    pickerSheetOpen ||
    backupOpen ||
    holidayModalOpen ||
    birthdayModalOpen ||
    reminderModalOpen ||
    contactProfileOpen ||
    importContactsOpen ||
    conflictsModalOpen ||
    linkContactOpen ||
    reminderDetailOpen ||
    mobileSheetOpen;

  // Global keyboard shortcut (`/` or Cmd/Ctrl+K) to open universal search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!interactiveRef.current) return;
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
        return;
      }
      if (!isInput && e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const dismissOverlay = useCallback(
    (overlay: OverlayKey) => {
      triggerHapticLight(
        preferencesRef.current.hapticsEnabled,
        preferencesRef.current.hapticIntensity,
      );
      switch (overlay) {
        case 'actionMenu':
          setActionMenuOpen(false);
          break;
        case 'tabShortcutMenu':
          setTabShortcutMenuOpen(false);
          break;
        case 'pickerSheet':
          setPickerMode('none');
          break;
        case 'linkContact':
          setLinkContactTarget(null);
          break;
        case 'conflictsModal':
          setConflictsModalOpen(false);
          break;
        case 'importContacts':
          setImportContactsOpen(false);
          break;
        case 'contactProfile':
          setSelectedProfileBirthdayId(null);
          break;
        case 'search':
          setSearchOpen(false);
          break;
        case 'dateConverter':
          setDateConverterOpen(false);
          break;
        case 'creationSheet':
          setCreationSheetOpen(false);
          break;
        case 'backup':
          setBackupOpen(false);
          break;
        case 'holidayModal':
          setHolidayModalOpen(false);
          break;
        case 'birthdayModal':
          setBirthdayModalOpen(false);
          break;
        case 'reminderModal':
          setReminderModalOpen(false);
          break;
        case 'reminderDetail':
          setReminderDetailOpen(false);
          break;
        case 'mobileSheet':
          setMobileSheetOpen(false);
          break;
      }
    },
    [preferencesRef],
  );

  const handleOpenCreationSheet = useCallback(
    (initialDate: BsDate | null = null) => {
      setCreationInitialDate(initialDate);
      setCreationSheetOpen(true);
      triggerHapticLight(
        preferencesRef.current.hapticsEnabled,
        preferencesRef.current.hapticIntensity,
      );
    },
    [preferencesRef],
  );

  const handleOpenAddBirthday = useCallback(
    (initialDate: BsDate | null = null) => {
      setEditingBirthday(null);
      setBirthdayInitialDate(initialDate);
      setBirthdayModalOpen(true);
      triggerHapticLight(
        preferencesRef.current.hapticsEnabled,
        preferencesRef.current.hapticIntensity,
      );
    },
    [preferencesRef],
  );

  const handleOpenEditBirthday = useCallback(
    (b: UpcomingBirthday) => {
      const fullRecord = birthdaysRef.current.find((item) => item.id === b.id);
      setEditingBirthday(
        fullRecord ?? {
          id: b.id,
          name: b.name,
          bsBirthYear: b.bsBirthYear,
          bsMonth: b.bsMonth,
          bsDay: b.bsDay,
          phone: b.phone,
          relationship: b.relationship,
          note: b.note,
          remindDaysBefore: b.remindDaysBefore,
          photoPreference: b.photoPreference,
          customPhotoDataUrl: b.customPhotoDataUrl,
          googlePhotoDataUrl: b.googlePhotoDataUrl,
          googlePhotoUrl: b.googlePhotoUrl,
          googlePhotoDefault: b.googlePhotoDefault,
          dateSource: b.dateSource,
          originalAdBirthdate: b.originalAdBirthdate,
          bsConversionVerified: b.bsConversionVerified,
          bsConversionNote: b.bsConversionNote,
          googleContact: b.googleContact,
          createdAt: b.createdAt,
          updatedAt: b.updatedAt,
        },
      );
      setBirthdayInitialDate(null);
      setBirthdayModalOpen(true);
    },
    [birthdaysRef],
  );

  const handleOpenAddReminder = useCallback(
    (initialDate: BsDate | null = null) => {
      setEditingReminder(null);
      setReminderInitialDate(initialDate);
      setReminderModalOpen(true);
      triggerHapticLight(
        preferencesRef.current.hapticsEnabled,
        preferencesRef.current.hapticIntensity,
      );
    },
    [preferencesRef],
  );

  const handleOpenEditReminder = useCallback((rem: CustomReminder) => {
    setEditingReminder(rem);
    setReminderInitialDate(null);
    setReminderModalOpen(true);
  }, []);

  const handleOpenAddHoliday = useCallback(
    (initialDate: BsDate | null = null) => {
      setEditingHoliday(null);
      setHolidayInitialDate(initialDate);
      setHolidayModalOpen(true);
      triggerHapticLight(
        preferencesRef.current.hapticsEnabled,
        preferencesRef.current.hapticIntensity,
      );
    },
    [preferencesRef],
  );

  const handleOpenEditHoliday = useCallback((h: Holiday) => {
    setEditingHoliday(h);
    setHolidayInitialDate(null);
    setHolidayModalOpen(true);
  }, []);

  const handleOpenBackup = useCallback(
    (scope: BackupScope = 'full') => {
      setBackupInitialScope(scope);
      setBackupOpen(true);
      triggerHapticLight(
        preferencesRef.current.hapticsEnabled,
        preferencesRef.current.hapticIntensity,
      );
    },
    [preferencesRef],
  );

  return {
    actionMenuOpen,
    setActionMenuOpen,
    tabShortcutMenuOpen,
    setTabShortcutMenuOpen,
    searchOpen,
    setSearchOpen,
    dateConverterOpen,
    setDateConverterOpen,
    mobileSheetOpen,
    setMobileSheetOpen,
    reminderDetailOpen,
    setReminderDetailOpen,
    pickerMode,
    setPickerMode,
    pickerSheetOpen,
    selectedProfileBirthdayId,
    setSelectedProfileBirthdayId,
    contactProfileOpen,
    importContactsOpen,
    setImportContactsOpen,
    conflictsModalOpen,
    setConflictsModalOpen,
    linkContactTarget,
    setLinkContactTarget,
    linkContactOpen,
    birthdayModalOpen,
    setBirthdayModalOpen,
    editingBirthday,
    birthdayInitialDate,
    reminderModalOpen,
    setReminderModalOpen,
    editingReminder,
    reminderInitialDate,
    holidayModalOpen,
    setHolidayModalOpen,
    editingHoliday,
    holidayInitialDate,
    creationSheetOpen,
    setCreationSheetOpen,
    creationInitialDate,
    backupOpen,
    setBackupOpen,
    backupInitialScope,
    overlaysRef,
    anyOverlayOpen,
    dismissOverlay,
    handleOpenCreationSheet,
    handleOpenAddBirthday,
    handleOpenEditBirthday,
    handleOpenAddReminder,
    handleOpenEditReminder,
    handleOpenAddHoliday,
    handleOpenEditHoliday,
    handleOpenBackup,
  };
}
