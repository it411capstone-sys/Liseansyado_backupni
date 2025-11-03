

export type Checklist = {
    vesselColor?: boolean;
    maritimeClearance?: boolean;
    coastGuardClearance?: boolean;
    gearRegulations?: boolean;
    noIllegalMods: boolean;
};

export type FeeItem = {
    item: string;
    fee: number;
    hasQuantity?: boolean;
    unit?: string;
};

export type SubmittedFeeItem = FeeItem & {
    quantity: number;
};

export type FeeSummary = {
    items: SubmittedFeeItem[];
    total: number;
};

export const feeCategories = {
    vessels: [
        { item: "Pump boat less than 10 HP", fee: 330.00 },
        { item: "Pump boat 10 HP to 16 HP", fee: 360.00 },
        { item: "Pump boat 16 HP and above but less than 3 G.T", fee: 500.00 },
        { item: "Non-motorized fishing boat", fee: 50.00 },
        { item: "Banca with sail (layag)", fee: 50.00 },
        { item: "Municipal fisherfolk", fee: 50.00 },
    ],
    certificates: [
        { item: "CERTIFICATE OF NUMBER", fee: 120.00 },
        { item: "PERMIT TO OPERATE", fee: 120.00 },
        { item: "MOTORBOAT OPERATORS PERMIT", fee: 120.00 },
    ],
    nets: [
        { item: "For each pocot 5 bundles below (length)", fee: 200.00 },
        { item: "For each pocot 5-10 bundles (length)", fee: 300.00 },
        { item: "For each additional 1 bundle in length", fee: 50.00, hasQuantity: true, unit: "bundle" },
        { item: "Anod", fee: 20.00 },
        { item: "Pamarongoy with motorboat", fee: 100.00 },
        { item: "Pamarongoy without motorboat", fee: 50.00 },
        { item: "Palaran or drift gill net (panglaklak) - 1-10m", fee: 100.00 },
        { item: "Palaran or drift gill net (panglaklak) - 10-25m", fee: 120.00 },
        { item: "Palaran or drift gill net (panglaklak) - 25m+", fee: 150.00 },
        { item: "Panganduhaw or Panulid - 20-50m", fee: 200.00 },
        { item: "Panganduhaw or Panulid - additional 50m", fee: 20.00, hasQuantity: true, unit: "50m" },
        { item: "Sapyao / sarap", fee: 200.00 },
        { item: "Pamo / Pamangsi", fee: 600.00 },
        { item: "Basnig / baling", fee: 800.00 },
        { item: "Baling (special permit)", fee: 350.00 },
    ],
    otherGears: [
        { item: "Lamp and spear", fee: 50.00 },
        { item: "Bow and Arrow with light", fee: 100.00 },
        { item: "Scoop net with light (sarap)", fee: 100.00 },
        { item: "Jigs (squid – kayongkong. Ect)", fee: 50.00 },
    ],
    traps: [
        { item: "Crab lift net (pintol)", fee: 50.00 },
        { item: "Crab lift net - In excess to 100 sq.m", fee: 2.00, hasQuantity: true, unit: "sq.m." },
        { item: "Crab pot (panggal/anglambay/bantak)", fee: 50.00 },
        { item: "Crab pot - In excess of 100 sq.m.", fee: 2.00, hasQuantity: true, unit: "sq.m." },
        { item: "Lobster pot (bubo pagbanagan)", fee: 110.00 },
        { item: "Lobster pot - In excess of 100 sq.m.", fee: 3.00, hasQuantity: true, unit: "sq.m." },
        { item: "Fish Pot-large (bubo-hampas, pangal, timing)", fee: 110.00 },
        { item: "Fish Pot-large - In excess of 100 sq.m.", fee: 3.00, hasQuantity: true, unit: "sq.m." },
        { item: "Squid Pot (bubo pangnokus) Bungsod", fee: 110.00 },
        { item: "Squid Pot - In excess of 100 sq.m.", fee: 3.00, hasQuantity: true, unit: "sq.m" },
        { item: "Bungsod", fee: 150.00 },
    ],
    hookAndLine: [
        { item: "Simple Hook and lines (bira-bira; pamingwit; ton-ton)", fee: 100.00 },
        { item: "Hook and lines with float (pamataw)", fee: 100.00 },
        { item: "Multiple handline (undak-undak; birabira; tuwang-tuwang)", fee: 100.00 },
        { item: "Drag handlines (Margati/bahan)", fee: 300.00 },
        { item: "Troll line (lambu; palangre – lutaw)", fee: 170.00 },
    ],
};

export type Inspection = {
  id: string;
  registrationId: string;
  vesselName: string;
  inspector: string;
  scheduledDate: Date;
  status: 'Scheduled' | 'Completed' | 'Flagged' | 'Pending';
  checklist: Checklist | null;
  inspectorNotes: string | null;
  photos: { name: string, url: string }[] | null;
  feeSummary: FeeSummary | null;
};

export type Payment = {
  id: string; // Firestore document ID
  transactionId: string;
  referenceNumber: string; // OR Number from MTO
  date: string;
  payerId: string; // Changed from payerName
  payerName: string;
  registrationId: string;
  amount: number;
  status: 'Paid' | 'Pending' | 'Failed' | 'For Verification';
  paymentMethod: string;
  uploadedReceiptUrl?: string | null;
  uploadedOrNumber?: string | null;
  mtoVerifiedStatus?: 'unverified' | 'verified' | 'mismatch';
};

export type Registration = {
  id: string;
  ownerId: string; // New field
  ownerName: string;
  email: string;
  contact: string;
  address: string;
  vesselName: string;
  gearType: string;
  type: 'Vessel' | 'Gear';
  registrationDate: string;
  expiryDate: string;
  status: 'Approved' | 'Pending' | 'Rejected' | 'Expired' | 'Paid' | 'Licensed';
  vesselDetails: string;
  fishingGearDetails: string;
  fishermanProfile: string;
  history: {
      action: string;
      date: string;
      actor: string;
  }[];
  boatrVerified: boolean;
  fishrVerified: boolean;
  photos: string[];
  renewalFor?: string;
  vesselType?: string;
  horsePower?: string;
  engineMake?: string;
  engineSerialNumber?: string;
  grossTonnage?: string;
  length?: string;
  breadth?: string;
  depth?: string;
  specifications?: string;
  placeBuilt?: string;
  materialUsed?: string;
  homePort?: string;
  mfvrNo?: string;
  ssensNo?: string;
  mgClearanceNo?: string;
  avatarUrl?: string;
};

export type Feedback = {
  id: string;
  date: string;
  submittedBy: string;
  type: 'Complaint' | 'Suggestion' | 'Inquiry' | 'Bug' | 'Other';
  status: 'New' | 'In Progress' | 'Resolved' | 'Denied';
  subject: string;
  message: string;
};

export type ContactMessage = {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  submittedAt: string;
  status: 'New' | 'Read' | 'Archived';
};

export type VerificationStatus = 'Pending' | 'Approved' | 'Rejected';

export type VerificationSubmission = {
  id: string;
  fisherfolkId: string;
  dateSubmitted: string;
  fishRId: string;
  barangayCertUrl: string;
  cedulaUrl: string;
  fishRStatus: VerificationStatus;
  barangayCertStatus: VerificationStatus;
  cedulaStatus: VerificationStatus;
  rejectionReason?: string;
  overallStatus?: 'Pending' | 'Approved' | 'Rejected';
};

export type Notification = {
  id: string;
  userId: string;
  date: string;
  title: string;
  message: string;
  type: 'Alert' | 'Info' | 'Success' | 'Error';
  category: 'Registration' | 'Payment' | 'License' | 'General' | 'Verification' | 'Inspection';
  isRead: boolean;
};

export type AdminNotification = {
  id: string;
  date: string;
  title: string;
  message: string;
  category: 'Verification' | 'Registration' | 'Inspection' | 'Payment' | 'License' | 'Feedback';
  isRead: boolean;
  link: string;
};

export type Fisherfolk = {
  uid: string;
  email: string;
  firstName: string;
  lastName: string;
  displayName: string;
  contact?: string;
  address?: string;
  birthday?: string;
  fishRNo?: string;
  boatRNo?: string;
  isVerified: boolean;
  avatarUrl?: string;
  lastActivity?: string;
};

export type Admin = {
    uid: string;
    name: string;
    email: string;
    role: 'mao' | 'mto' | 'mao_inspector' | 'mao_help_desk';
}

export type License = {
  id: string;
  registrationId: string;
  name: string;
  type: 'Vessel' | 'Gear';
  issueDate: string;
  expiryDate: string;
  status: 'Active' | 'Expired' | 'Revoked';
  ownerEmail: string;
  contact?: string;
  address?: string;
}

export type CaravanEvent = {
    id: string;
    name: string;
    location: string;
    date: string;
    attendees: string[]; // List of fisherfolk uids
};

export type AuditLogAction =
  // Page Views
  | 'ADMIN_PAGE_VIEW'

  // User Authentication (All Roles)
  | 'USER_LOGIN'
  | 'USER_LOGOUT'
  | 'USER_CREATED'
  | 'PASSWORD_RESET_REQUESTED'
  
  // Fisherfolk Actions
  | 'FISHERFOLK_PROFILE_UPDATED'
  | 'FISHERFOLK_VERIFICATION_SUBMITTED'
  | 'FISHERFOLK_REGISTRATION_SUBMITTED'
  | 'FISHERFOLK_RENEWAL_SUBMITTED'
  | 'FISHERFOLK_PAYMENT_RECEIPT_UPLOADED'
  | 'FISHERFOLK_FEEDBACK_SUBMITTED'

  // Admin Actions: Verification
  | 'ADMIN_VERIFICATION_SUBMISSION_VIEWED'
  | 'ADMIN_VERIFICATION_DOCUMENT_APPROVED'
  | 'ADMIN_VERIFICATION_DOCUMENT_REJECTED'
  | 'ADMIN_VERIFICATION_FINALIZED_APPROVED'
  | 'ADMIN_VERIFICATION_FINALIZED_REJECTED'
  // Admin Actions: Registration
  | 'ADMIN_REGISTRATION_VIEWED'
  | 'ADMIN_REGISTRATION_APPROVED'
  | 'ADMIN_REGISTRATION_REJECTED'
  | 'ADMIN_REGISTRATION_DELETED'
  // Admin Actions: Inspection
  | 'ADMIN_INSPECTION_SCHEDULED'
  | 'ADMIN_INSPECTION_UPDATED'
  | 'ADMIN_INSPECTION_DELETED'
  | 'ADMIN_INSPECTION_COMPLETED'
  | 'ADMIN_INSPECTION_FLAGGED'
  // Admin/MTO Actions: Payment
  | 'ADMIN_PAYMENT_VIEWED'
  | 'MTO_PAYMENT_CERTIFIED'
  | 'MAO_PAYMENT_VERIFIED' // Final verification
  | 'ADMIN_PAYMENT_REJECTED'
  // Admin Actions: License
  | 'ADMIN_LICENSE_ISSUED'
  | 'ADMIN_LICENSE_VIEWED'
  | 'ADMIN_LICENSE_PRINTED'
  | 'ADMIN_LICENSE_REVOKED'
  // Admin Actions: Messages
  | 'ADMIN_MESSAGE_VIEWED'
  | 'ADMIN_MESSAGE_STATUS_CHANGED'
  | 'ADMIN_MESSAGE_REPLIED'
  // Admin Actions: Caravan
  | 'ADMIN_CARAVAN_EVENT_CREATED'
  | 'ADMIN_CARAVAN_EVENT_DELETED';

export type AuditLog = {
    id: string; // Firestore document ID
    timestamp: any; // Should be a Firestore ServerTimestamp
    userId: string; // UID of the user who performed the action
    userName: string; // Name of the user for readability
    action: AuditLogAction;
    target: {
        type: 'registration' | 'payment' | 'user' | 'inspection' | 'license' | 'message' | 'verification' | 'caravan';
        id: string; // Document ID of the affected resource
    };
    details?: Record<string, any>; // For extra context, e.g., { fromStatus: 'Pending', toStatus: 'Approved' }
};
