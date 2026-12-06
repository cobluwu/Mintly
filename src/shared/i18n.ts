import type { LanguageCode, RunwayPace, SpendingCategory } from './types';

export interface TranslationBundle {
  nav: {
    home: string;
    activity: string;
    plans: string;
    circles: string;
    coach: string;
  };
  greeting: {
    morning: string;
    afternoon: string;
    evening: string;
    subtitleAhead: string;
    subtitleOnTrack: string;
    subtitleCaution: string;
    subtitleOver: string;
  };
  home: {
    welcomeBack: string;
    overviewSubtitle: string;
    overviewToggle: string;
    budgetToggle: string;
    totalBalance: string;
    liquidCash: string;
    runwayTitle: string;
    pocketMoneyIn: string;
    cycleBadge: string;
    perDay: string;
    fixedBillsProtected: string;
    duePrefix: string;
    daysLeft: string;
    dailySafe: string;
    upcomingBills: string;
    spentCycle: string;
    weeklyPulse: string;
    quickActions: string;
    addExpense: string;
    addIncome: string;
    splitBill: string;
    addVault: string;
    viewAll: string;
    viewPlanDetails: string;
    categoryBudgets: string;
    challengeSuffix: string;
    streakDayLabel: string;
    laptopGoalDesc: string;
    boostPrefix: string;
    paceLabels: Record<RunwayPace, string>;
  };
  activity: {
    title: string;
    searchPlaceholder: string;
    all: string;
    expenses: string;
    income: string;
    importCsv: string;
    empty: string;
    emptyDesc: string;
    thisMonthSoFar: string;
    vsLastMonth: string;
    activeMonthlyCycle: string;
    topPrefix: string;
    moneyIn: string;
    moneyOut: string;
    saved: string;
    filter: string;
    reset: string;
    transferMode: string;
    moreCategories: string;
    categoryBreakdownTitle: string;
    categoryBreakdownSubtitle: string;
    entriesAcrossAccounts: string;
    paidBy: string;
    fromPrefix: string;
    paidToPrefix: string;
    modeLabel: string;
    accountLabel: string;
    trustLabel: string;
    addNote: string;
    editNote: string;
    splitThis: string;
    reverse: string;
  };
  plans: {
    title: string;
    monthlyPlans: string;
    vaults: string;
    plansToggle: string;
    vaultsToggle: string;
    monthlySpend: string;
    totalLimitSuffix: string;
    onTrackSuffix: string;
    headroomLeft: string;
    usedLabel: string;
    savedAcrossGoals: string;
    combinedTargets: string;
    fundedSuffix: string;
    activeVaults: string;
    autoPaceSuffix: string;
    roundUpTitle: string;
    roundUpDescPrefix: string;
    roundUpSaveTo: string;
    contribute: string;
    ofTarget: string;
    leftSuffix: string;
    overPlanSuffix: string;
    weeksLeft: string;
    completed: string;
    milestoneTip: string;
    activeNudges: string;
  };
  circles: {
    title: string;
    addSplit: string;
    whoOwesWhom: string;
    allSettled: string;
    allSettledSub: string;
    settleUp: string;
    settleUpi: string;
    owes: string;
    netOwedToYou: string;
    netShareOwed: string;
    circleBalance: string;
    owedToYouBadge: string;
    youOweBadge: string;
    owesYouBadge: string;
    transferBadge: string;
    allSettledBadge: string;
    settledShort: string;
    getsBack: string;
    owesPool: string;
    squadBalances: string;
    inCircle: string;
    sharedLedger: string;
    entriesLabel: string;
    remind: string;
    poolPrefix: string;
    splitsLabel: string;
    pendingSuffix: string;
    paidByPrefix: string;
    splitWaysSuffix: string;
    yourSharePrefix: string;
  };
  coach: {
    title: string;
    subtitle: string;
    chatToggle: string;
    ledgerToggle: string;
    liveBadge: string;
    thinkingBadge: string;
    thinkingCopy: string;
    readingAccounts: string;
    confirmedLabel: string;
    estimateLabel: string;
    verdictLabel: string;
    breakdownLabel: string;
    askPlaceholder: string;
    send: string;
    emptyInsightPrefix: string;
    emptySubline: string;
    viewMyPlan: string;
    recentConversations: string;
    recentConversationsSub: string;
    disclaimer: string;
    groundedAccountsTitle: string;
    totalAcrossAccounts: string;
    billsProtected: string;
    vaultsTrackedTitle: string;
    askSavingsPlan: string;
    suggestions: string[];
  };
  categories: Record<SpendingCategory, string>;
  settings: {
    profileTitle: string;
    language: string;
    appearance: string;
    currency: string;
    allowanceCycle: string;
    nextPocketMoney: string;
    cloudSync: string;
    signInGoogle: string;
    signOut: string;
    resetDemo: string;
    appLock: string;
    changePinBiometric: string;
    appLockOn: string;
    appLockOff: string;
  };
  extras: {
    moneyReport: string;
    mintCoins: string;
    campusNudges: string;
    setupWizard: string;
    orbThemes: string;
    fixedBills: string;
  };
}

const ENGLISH_BUNDLE: TranslationBundle = {
  nav: { home: 'Home', activity: 'Activity', plans: 'Plans', circles: 'Circles', coach: 'Coach' },
  greeting: {
    morning: 'Morning',
    afternoon: 'Hey',
    evening: 'Evening',
    subtitleAhead: 'Your monthly buffer looks comfortably ahead.',
    subtitleOnTrack: 'Steady pace — right on your semester rhythm.',
    subtitleCaution: 'Heads up, daily safe-to-spend is tightening.',
    subtitleOver: 'Fixed hostel & mobile bills take priority right now.',
  },
  home: {
    welcomeBack: 'Welcome back',
    overviewSubtitle: "Here's your account overview",
    overviewToggle: 'Overview',
    budgetToggle: 'Budget',
    totalBalance: 'Available Across Accounts',
    liquidCash: 'Liquid Spendable',
    runwayTitle: 'Allowance Runway',
    pocketMoneyIn: 'Pocket money in',
    cycleBadge: '1st cycle',
    perDay: '/ day',
    fixedBillsProtected: 'fixed bills protected',
    duePrefix: 'Due',
    daysLeft: 'days left',
    dailySafe: 'Daily Safe-to-Spend',
    upcomingBills: 'Reserved for bills',
    spentCycle: 'Spent this cycle',
    weeklyPulse: '7-Day Spending Pulse',
    quickActions: 'Quick Actions',
    addExpense: 'Add Expense',
    addIncome: 'Income',
    splitBill: 'Split',
    addVault: 'Save',
    viewAll: 'View All',
    viewPlanDetails: 'View Plan Details',
    categoryBudgets: 'Category Budgets',
    challengeSuffix: 'Challenge',
    streakDayLabel: 'Day 5 of 7',
    laptopGoalDesc: 'Tuck away spare chai & tutoring cash to hit your B.Tech laptop goal.',
    boostPrefix: 'Boost',
    paceLabels: {
      ahead: 'Ahead of Pace',
      on_track: 'On Track',
      caution: 'Watch Pace',
      over: 'Tight Buffer',
    },
  },
  activity: {
    title: 'Activity',
    searchPlaceholder: 'Search merchant, UPI or note...',
    all: 'All',
    expenses: 'Expenses',
    income: 'Income',
    importCsv: 'Import',
    empty: 'No matching entries yet.',
    emptyDesc: 'Try clearing your search or adjusting filters to see your full UPI & campus cashflow.',
    thisMonthSoFar: 'This month so far',
    vsLastMonth: 'vs last month',
    activeMonthlyCycle: 'Active monthly cycle',
    topPrefix: 'Top',
    moneyIn: 'Money in',
    moneyOut: 'Money out',
    saved: 'Saved',
    filter: 'Filter',
    reset: 'Reset',
    transferMode: 'Transfer',
    moreCategories: 'more',
    categoryBreakdownTitle: 'All Spending Categories',
    categoryBreakdownSubtitle: 'Remaining categories outside your top 4 this month',
    entriesAcrossAccounts: 'across',
    paidBy: 'Paid by',
    fromPrefix: 'From',
    paidToPrefix: 'Paid to',
    modeLabel: 'Mode',
    accountLabel: 'Account',
    trustLabel: 'Trust',
    addNote: 'Add note',
    editNote: 'Edit note',
    splitThis: 'Split this',
    reverse: 'Reverse',
  },
  plans: {
    title: 'Plans & Vaults',
    monthlyPlans: 'Monthly Budgets',
    vaults: 'Savings Vaults',
    plansToggle: 'Plans',
    vaultsToggle: 'Vaults',
    monthlySpend: 'Monthly plan spend',
    totalLimitSuffix: 'total limit',
    onTrackSuffix: 'on track',
    headroomLeft: 'headroom left',
    usedLabel: 'used',
    savedAcrossGoals: 'Saved across goals',
    combinedTargets: 'combined targets',
    fundedSuffix: 'funded',
    activeVaults: 'active vaults',
    autoPaceSuffix: 'auto-pace',
    roundUpTitle: '₹10 Auto Round-Ups',
    roundUpDescPrefix: 'Rounds every UPI spend to the next ₹10 into',
    roundUpSaveTo: 'Save spare change to:',
    contribute: 'Boost Vault',
    ofTarget: 'of',
    leftSuffix: 'left',
    overPlanSuffix: 'over plan',
    weeksLeft: 'wks est.',
    completed: 'Goal Reached',
    milestoneTip: 'Milestone tip: Dropping ₹500 after tutoring payouts shaves a full week off your Laptop Fund.',
    activeNudges: 'active',
  },
  circles: {
    title: 'Circles',
    addSplit: 'Add Split',
    whoOwesWhom: 'Who Owes Whom',
    allSettled: 'Everyone is squared up.',
    allSettledSub: '',
    settleUp: 'Settle',
    settleUpi: 'Settle UPI',
    owes: 'owes',
    netOwedToYou: 'Owed to you',
    netShareOwed: 'You owe',
    circleBalance: 'All settled',
    owedToYouBadge: 'Owed to you',
    youOweBadge: 'You owe',
    owesYouBadge: 'Owes you',
    transferBadge: 'Transfer',
    allSettledBadge: 'All settled',
    settledShort: 'Settled',
    getsBack: 'Gets back',
    owesPool: 'Owes',
    squadBalances: 'Squad Balances',
    inCircle: 'people',
    sharedLedger: 'Shared Ledger',
    entriesLabel: 'splits',
    remind: 'Remind',
    poolPrefix: 'Pool',
    splitsLabel: 'splits',
    pendingSuffix: 'pending',
    paidByPrefix: 'Paid by',
    splitWaysSuffix: 'ways',
    yourSharePrefix: 'Share',
  },
  coach: {
    title: 'Mochi Coach',
    subtitle: '',
    chatToggle: 'Coach',
    ledgerToggle: 'Ledger',
    liveBadge: '',
    thinkingBadge: 'Thinking…',
    thinkingCopy: 'Checking your numbers…',
    readingAccounts: 'accounts ·',
    confirmedLabel: 'Available',
    estimateLabel: 'Daily safe',
    verdictLabel: 'Verdict',
    breakdownLabel: 'Breakdown',
    askPlaceholder: 'Ask Mochi anything…',
    send: 'Ask',
    emptyInsightPrefix: "Today's safe-to-spend",
    emptySubline: 'Fixed bills are already set aside.',
    viewMyPlan: 'View my plan',
    recentConversations: 'Quick asks',
    recentConversationsSub: '',
    disclaimer: 'Mochi gives budgeting guidance, not financial advice.',
    groundedAccountsTitle: 'Accounts',
    totalAcrossAccounts: 'Available',
    billsProtected: 'Reserved for bills',
    vaultsTrackedTitle: 'Vaults',
    askSavingsPlan: 'Build a savings plan',
    suggestions: [
      'Can I swing an ₹800 fest pass?',
      'Where’s an easy ₹500 to trim?',
      'When do I hit my Laptop Fund?',
      'Swiggy tonight — yes or pass?',
    ],
  },
  categories: {
    dining: 'Food & Chai',
    groceries: 'Snacks & Groceries',
    transport: 'Commute',
    textbooks: 'Books & Stationery',
    subscriptions: 'Recharge & Subs',
    fun: 'Fests & Outings',
    rent: 'Hostel & Mess',
    health: 'Health & Gym',
    laundry: 'Laundry & Hostel',
    festivals: 'Gifts & Festivals',
    trips: 'Trips',
    income: 'Income',
    savings: 'Vault Transfer',
  },
  settings: {
    profileTitle: 'Student Workspace',
    language: 'Language',
    appearance: 'Appearance',
    currency: 'Currency',
    allowanceCycle: 'Monthly Pocket Money',
    nextPocketMoney: 'Next Pocket Money',
    cloudSync: 'Cloud Sync',
    signInGoogle: 'Sign in with Google',
    signOut: 'Sign Out',
    resetDemo: 'Reset demo data',
    appLock: 'App Lock',
    changePinBiometric: 'Change PIN / Re-register biometric',
    appLockOn: 'Protected',
    appLockOff: 'Off',
  },
  extras: {
    moneyReport: 'Monthly Report',
    mintCoins: 'Mint Coins',
    campusNudges: 'Campus Calendar',
    setupWizard: 'Personalize Setup (4 steps)',
    orbThemes: 'Orb Themes',
    fixedBills: 'Fixed Bills & Autopay',
  },
};

const HINGLISH_BUNDLE: TranslationBundle = {
  nav: { home: 'Home', activity: 'Hisaab', plans: 'Plans', circles: 'Circles', coach: 'Coach' },
  greeting: {
    morning: 'Subah bakhair',
    afternoon: 'Hey',
    evening: 'Good evening',
    subtitleAhead: 'Is mahine ka budget kaafi comfortable chal raha hai.',
    subtitleOnTrack: 'Is mahine ka budget ekdum on track hai.',
    subtitleCaution: 'Thoda dhyan rakhna, daily safe-to-spend tight ho raha hai.',
    subtitleOver: 'Hostel mess aur bills pehle — extras thoda pause karte hain.',
  },
  home: {
    welcomeBack: 'Wapas aane par welcome',
    overviewSubtitle: 'Aapke saare accounts ka live overview',
    overviewToggle: 'Overview',
    budgetToggle: 'Budget',
    totalBalance: 'Accounts Mein Kul Balance',
    liquidCash: 'Kharch karne layak',
    runwayTitle: 'Allowance Runway',
    pocketMoneyIn: 'Pocket money aane mein',
    cycleBadge: '1st cycle',
    perDay: '/ din',
    fixedBillsProtected: 'fixed bills safe rakhe hain',
    duePrefix: 'Due',
    daysLeft: 'din baaki',
    dailySafe: 'Aaj ka safe-to-spend',
    upcomingBills: 'Bills ke liye reserved',
    spentCycle: 'Is cycle mein kharch',
    weeklyPulse: 'Hafte ka kharch',
    quickActions: 'Quick Actions',
    addExpense: 'Kharch Likho',
    addIncome: 'Income',
    splitBill: 'Split',
    addVault: 'Save',
    viewAll: 'Sab Dekho',
    viewPlanDetails: 'Plan Details Dekho',
    categoryBudgets: 'Category Budgets',
    challengeSuffix: 'Challenge',
    streakDayLabel: 'Din 5 / 7',
    laptopGoalDesc: 'Chai aur tutoring ke spare paise jod ke B.Tech laptop goal poora karo.',
    boostPrefix: 'Boost',
    paceLabels: {
      ahead: 'Ahead of Pace',
      on_track: 'On Track',
      caution: 'Thoda Tight',
      over: 'Bills Priority',
    },
  },
  activity: {
    title: 'Hisaab',
    searchPlaceholder: 'Merchant, UPI ya note search...',
    all: 'Sab',
    expenses: 'Kharch',
    income: 'Income',
    importCsv: 'Import',
    empty: 'Abhi koi matching entry nahi mili.',
    emptyDesc: 'Search clear karein ya filters adjust karein apna poora UPI aur campus cashflow dekhne ke liye.',
    thisMonthSoFar: 'Is mahine ab tak kharch',
    vsLastMonth: 'pichle mahine se',
    activeMonthlyCycle: 'Active monthly cycle',
    topPrefix: 'Top',
    moneyIn: 'Paise aaye',
    moneyOut: 'Paise gaye',
    saved: 'Bachat',
    filter: 'Filter',
    reset: 'Reset',
    transferMode: 'Transfer',
    moreCategories: 'aur',
    categoryBreakdownTitle: 'Baaki Categories Ka Hisaab',
    categoryBreakdownSubtitle: 'Top 4 ke alawa is mahine ki baaki spending categories',
    entriesAcrossAccounts: 'in',
    paidBy: 'Paid by',
    fromPrefix: 'Se',
    paidToPrefix: 'Kisko',
    modeLabel: 'Mode',
    accountLabel: 'Account',
    trustLabel: 'Status',
    addNote: 'Note likho',
    editNote: 'Note badlo',
    splitThis: 'Split karo',
    reverse: 'Undo karo',
  },
  plans: {
    title: 'Plans & Vaults',
    monthlyPlans: 'Monthly Budgets',
    vaults: 'Goal Vaults',
    plansToggle: 'Plans',
    vaultsToggle: 'Vaults',
    monthlySpend: 'Mahine ka plan kharch',
    totalLimitSuffix: 'kul limit',
    onTrackSuffix: 'on track',
    headroomLeft: 'baaki headroom',
    usedLabel: 'kharch hua',
    savedAcrossGoals: 'Goals mein kul bachat',
    combinedTargets: 'kul targets mein se',
    fundedSuffix: 'poora',
    activeVaults: 'active vaults',
    autoPaceSuffix: 'auto-pace',
    roundUpTitle: '₹10 Auto Round-Ups',
    roundUpDescPrefix: 'Har UPI kharch ko agle ₹10 pe round-up karke bhejta hai',
    roundUpSaveTo: 'Chhuta paisa bhejo:',
    contribute: 'Vault Boost',
    ofTarget: 'mein se',
    leftSuffix: 'baaki',
    overPlanSuffix: 'limit ke upar',
    weeksLeft: 'hafte est.',
    completed: 'Goal Poora Hua!',
    milestoneTip: 'Pro tip: Tutoring payout ke baad ₹500 daalne se Laptop Fund poora 1 hafta jaldi hoga.',
    activeNudges: 'active',
  },
  circles: {
    title: 'Circles',
    addSplit: 'Split Add Karo',
    whoOwesWhom: 'Kaun Kisko Dega',
    allSettled: 'Sabka hisaab barabar hai.',
    allSettledSub: '',
    settleUp: 'Settle',
    settleUpi: 'UPI Settle',
    owes: 'ko dena hai',
    netOwedToYou: 'Aapko lene hain',
    netShareOwed: 'Aapko dene hain',
    circleBalance: 'Sab settle hai',
    owedToYouBadge: 'Aapko milenge',
    youOweBadge: 'Aapko dene hain',
    owesYouBadge: 'Aapko dega',
    transferBadge: 'Transfer',
    allSettledBadge: 'Sab settle hai',
    settledShort: 'Sab settle hai',
    getsBack: 'Milenge',
    owesPool: 'Dene hain',
    squadBalances: 'Squad Hisaab',
    inCircle: 'log',
    sharedLedger: 'Shared Hisaab',
    entriesLabel: 'splits',
    remind: 'Yaad dilao',
    poolPrefix: 'Pool',
    splitsLabel: 'splits',
    pendingSuffix: 'baaki',
    paidByPrefix: 'Diya',
    splitWaysSuffix: 'logon mein',
    yourSharePrefix: 'Hissa',
  },
  coach: {
    title: 'Mochi Coach',
    subtitle: '',
    chatToggle: 'Coach',
    ledgerToggle: 'Hisaab',
    liveBadge: '',
    thinkingBadge: 'Soch raha hoon…',
    thinkingCopy: 'Numbers check kar raha hoon…',
    readingAccounts: 'accounts ·',
    confirmedLabel: 'Available',
    estimateLabel: 'Daily safe',
    verdictLabel: 'Faisla',
    breakdownLabel: 'Breakdown',
    askPlaceholder: 'Mochi se kuch bhi poocho…',
    send: 'Poocho',
    emptyInsightPrefix: 'Aaj ka safe-to-spend',
    emptySubline: 'Fixed bills pehle se side mein hain.',
    viewMyPlan: 'Mera plan dekho',
    recentConversations: 'Pichli baatcheet',
    recentConversationsSub: '',
    disclaimer: 'Mochi sirf budgeting guidance deta hai, financial advice nahi.',
    groundedAccountsTitle: 'Accounts',
    totalAcrossAccounts: 'Available',
    billsProtected: 'Bills ke liye safe',
    vaultsTrackedTitle: 'Vaults',
    askSavingsPlan: 'Savings plan banao',
    suggestions: [
      'Iss weekend ₹800 ka fest pass chalega?',
      '₹500 bina feel hue kahan bachaun?',
      'Laptop Fund kab poora hoga?',
      'Aaj raat Swiggy — haan ya pass?',
    ],
  },
  categories: {
    dining: 'Food & Chai',
    groceries: 'Snacks & Kirana',
    transport: 'Commute & Auto',
    textbooks: 'Books & Xerox',
    subscriptions: 'Recharge & Subs',
    fun: 'Fests & Outings',
    rent: 'Hostel & Mess',
    health: 'Health & Gym',
    laundry: 'Laundry & Hostel',
    festivals: 'Gifts & Festivals',
    trips: 'Trips',
    income: 'Income',
    savings: 'Vault Transfer',
  },
  settings: {
    profileTitle: 'Student Workspace',
    language: 'Bhasha / Language',
    appearance: 'Theme / Look',
    currency: 'Currency',
    allowanceCycle: 'Pocket Money Cycle',
    nextPocketMoney: 'Agli Pocket Money',
    cloudSync: 'Cloud Sync',
    signInGoogle: 'Google se Sign in',
    signOut: 'Sign Out',
    resetDemo: 'Demo data reset karo',
    appLock: 'App Lock',
    changePinBiometric: 'PIN badlo / Biometric re-register',
    appLockOn: 'Active',
    appLockOff: 'Off',
  },
  extras: {
    moneyReport: 'Monthly Hisaab',
    mintCoins: 'Mint Coins',
    campusNudges: 'Campus Calendar',
    setupWizard: 'Setup Customize Karo',
    orbThemes: 'Orb Themes',
    fixedBills: 'Fixed Bills & Autopay',
  },
};

export const TRANSLATIONS: Record<LanguageCode, TranslationBundle> = {
  en: ENGLISH_BUNDLE,
  hinglish: HINGLISH_BUNDLE,
};
