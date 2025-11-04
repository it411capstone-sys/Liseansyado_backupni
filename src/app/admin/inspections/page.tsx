

'use client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { type Checklist, type Inspection, type FeeSummary, Payment, Registration, AuditLogAction } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { MoreHorizontal, Upload, X, QrCode, Bell, Receipt, ArrowLeft, ListFilter, ArrowUpDown, User, Edit, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger, DropdownMenuSeparator, DropdownMenuCheckboxItem } from "@/components/ui/dropdown-menu";
import { useTranslation } from "@/contexts/language-context";
import React, { useMemo, useRef, useState, Suspense, useEffect } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import Image from "next/image";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogContent as AlertDialogContentComponent, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { db, storage } from "@/lib/firebase";
import { collection, onSnapshot, doc, updateDoc, deleteDoc, addDoc, query, orderBy, where, getDocs, getDoc } from "firebase/firestore";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { compressImage } from "@/lib/image-compression";
import { useAuth } from "@/hooks/use-auth";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";

const feeCategories = {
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
        { item: "Fish pot-large - In excess of 100 sq.m.", fee: 3.00, hasQuantity: true, unit: "sq.m." },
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

const inspectorsList = [
    { name: 'Inspector Dela Cruz', id: 'insp-001' },
    { name: 'Inspector Reyes', id: 'insp-002' },
    { name: 'Inspector Santos', id: 'insp-003' },
    { name: 'Not Assigned', id: 'unassigned' },
];

const createAuditLog = async (userId: string, userName: string, action: AuditLogAction, targetId: string, details?: any) => {
    try {
        await addDoc(collection(db, "auditLogs"), {
            timestamp: new Date(),
            userId: userId,
            userName: userName,
            action: action,
            target: {
                type: 'inspection',
                id: targetId,
            },
            details: details || {}
        });
    } catch (error) {
        console.error("Error writing audit log: ", error);
    }
};


function AdminInspectionsPageContent() {
    const { t } = useTranslation();
    const { toast } = useToast();
    const { user, userData } = useAuth();
    const [inspections, setInspections] = useState<Inspection[]>([]);
    const [allRegistrations, setAllRegistrations] = useState<Registration[]>([]);
    const [selectedInspectionToConduct, setSelectedInspectionToConduct] = useState<Inspection | null>(null);
    const [checklist, setChecklist] = useState<Checklist>({
        vesselColor: false,
        maritimeClearance: false,
        coastGuardClearance: false,
        gearRegulations: false,
        noIllegalMods: false,
    });
    const [inspectorNotes, setInspectorNotes] = useState("");
    const [photos, setPhotos] = useState<File[]>([]);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [selectedInspectionForDetails, setSelectedInspectionForDetails] = useState<Inspection | null>(null);
    const [inspectorName, setInspectorName] = useState("");
    
    const [isFeeDialogOpen, setIsFeeDialogOpen] = useState(false);
    const [submittedFeeSummary, setSubmittedFeeSummary] = useState<FeeSummary | null>(null);
    const [selectedFees, setSelectedFees] = useState<Record<string, boolean>>({});
    const [feeQuantities, setFeeQuantities] = useState<Record<string, number>>({});
    const [totalFee, setTotalFee] = useState(0);
    const [feeView, setFeeView] = useState<'selection' | 'summary'>('selection');

    const [statusFilters, setStatusFilters] = useState<string[]>([]);
    const [inspectorFilters, setInspectorFilters] = useState<string[]>([]);
    const [sortOption, setSortOption] = useState<string>("date-desc");
    
    // State for editable registration details
    const [editableRegDetails, setEditableRegDetails] = useState<Partial<Registration>>({});
    const [isEditingDetails, setIsEditingDetails] = useState(false);

    useEffect(() => {
        if (user && userData) {
            createAuditLog(user.uid, userData.displayName, 'ADMIN_PAGE_VIEW', 'inspections');
        }
    }, [user, userData]);
    
    useEffect(() => {
        const q = query(collection(db, "inspections"), orderBy("scheduledDate", "desc"));
        const unsubscribe = onSnapshot(q, (querySnapshot) => {
            const inspectionsData: Inspection[] = [];
            querySnapshot.forEach((doc) => {
                const data = doc.data();
                inspectionsData.push({ 
                    id: doc.id, 
                    ...data,
                    scheduledDate: data.scheduledDate.toDate() // Convert Timestamp to Date
                } as Inspection);
            });
            setInspections(inspectionsData);
        });
        return () => unsubscribe();
    }, []);

    useEffect(() => {
        const regQuery = query(collection(db, "registrations"));
        const unsubRegistrations = onSnapshot(regQuery, (regSnapshot) => {
            const regs: Registration[] = [];
            regSnapshot.forEach((doc) => {
                regs.push({ id: doc.id, ...doc.data() } as Registration);
            });
    
            const renewalQuery = query(collection(db, "licenseRenewals"));
            const unsubRenewals = onSnapshot(renewalQuery, (renewalSnapshot) => {
                const renewals: Registration[] = [];
                renewalSnapshot.forEach(doc => {
                    renewals.push({ id: doc.id, ...doc.data() } as Registration);
                });
                setAllRegistrations([...regs, ...renewals]);
            });
            return () => unsubRenewals();
        });
    
        return () => unsubRegistrations();
    }, []);
    
    useEffect(() => {
        if (allRegistrations.find(r => r.id === selectedInspectionToConduct?.registrationId)?.type === 'Vessel') {
            const { length, breadth, depth, vesselType } = editableRegDetails;
            const L = parseFloat(length || '0');
            const B = parseFloat(breadth || '0');
            const D = parseFloat(depth || '0');

            if (L > 0 && B > 0 && D > 0) {
                let constant = 0.5; // Default for simple boats
                const type = vesselType?.toLowerCase() || '';
                if (type.includes('power') || type.includes('motor')) {
                    constant = 0.67;
                } else if (type.includes('sail') && type.includes('keel')) {
                    constant = 0.375;
                } else if (type.includes('sail')) {
                    constant = 0.5;
                }

                const gt = (constant * L * B * D) / 100;
                setEditableRegDetails(prev => ({ ...prev, grossTonnage: gt.toFixed(2) }));
            }
        }
    }, [
        editableRegDetails.length, 
        editableRegDetails.breadth, 
        editableRegDetails.depth, 
        editableRegDetails.vesselType,
        allRegistrations,
        selectedInspectionToConduct
    ]);

    const scheduledInspections = useMemo(() => 
        inspections.filter(i => i.status === 'Scheduled'), 
    [inspections]);

    const calculateTotalFee = (
        currentSelectedFees: Record<string, boolean>,
        currentQuantities: Record<string, number>
    ) => {
        let total = 0;
        const allFees = Object.values(feeCategories).flat();
        for (const key in currentSelectedFees) {
            if (currentSelectedFees[key]) {
                const feeItem = allFees.find(item => item.item === key);
                if (feeItem) {
                    if (feeItem.hasQuantity) {
                        total += feeItem.fee * (currentQuantities[key] || 1);
                    } else {
                        total += feeItem.fee;
                    }
                }
            }
        }
        setTotalFee(total);
    };

    const handleFeeSelection = (item: string, isSelected: boolean) => {
        const newSelected = { ...selectedFees, [item]: isSelected };
        setSelectedFees(newSelected);
        calculateTotalFee(newSelected, feeQuantities);
    };

    const handleQuantityChange = (item: string, quantity: string) => {
        const numQuantity = Number(quantity) || 1;
        const newQuantities = { ...feeQuantities, [item]: numQuantity };
        setFeeQuantities(newQuantities);
        calculateTotalFee(selectedFees, newQuantities);
    };
    
    const handleSubmitFees = async () => {
        if (!selectedInspectionToConduct || !user || !userData) return;
    
        const allFeeItems = Object.values(feeCategories).flat();
        const summary: FeeSummary = {
            items: allFeeItems
                .filter(item => selectedFees[item.item])
                .map(item => ({
                    ...item,
                    quantity: feeQuantities[item.item] || 1,
                })),
            total: totalFee,
        };
        
        try {
            await updateDoc(doc(db, "inspections", selectedInspectionToConduct.id), { feeSummary: summary });
            setSubmittedFeeSummary(summary);
            setIsFeeDialogOpen(false);
            setFeeView('selection');
    
            const registration = allRegistrations.find(r => r.id === selectedInspectionToConduct.registrationId);
            
            if (registration) {
                await addDoc(collection(db, "payments"), {
                    transactionId: `PAY-${Date.now()}`,
                    referenceNumber: 'N/A',
                    date: new Date().toISOString().split('T')[0],
                    payerId: registration.ownerId,
                    payerName: registration.ownerName,
                    registrationId: registration.id,
                    amount: summary.total,
                    status: 'Pending',
                    paymentMethod: 'Over-the-Counter'
                });

                await createAuditLog(user.uid, userData.displayName, 'ADMIN_INSPECTION_COMPLETED', selectedInspectionToConduct.id, { feeTotal: summary.total });
                
                toast({
                    title: "Fees Submitted & Payment Generated",
                    description: `A new pending payment for ${registration.ownerName} has been created and is now visible on the payments page.`,
                });
            } else {
                toast({ variant: "destructive", title: "Error", description: `Could not find registration for ID ${selectedInspectionToConduct.registrationId}` });
            }

        } catch (error) {
            console.error("Error submitting fees or creating payment: ", error);
            toast({ variant: "destructive", title: "Error", description: "Could not submit fees or create payment record." });
        }
    };

    const handleChecklistChange = (key: keyof typeof checklist, value: boolean) => {
        setChecklist(prev => ({ ...prev, [key]: value }));
    };
    
    const handleSelectInspectionToConduct = (inspectionId: string) => {
        const inspection = inspections.find(i => i.id === inspectionId);
        if (inspection) {
            setSelectedInspectionToConduct(inspection);
            setInspectorName(inspection.inspector === "Not Assigned" ? "" : inspection.inspector);
            setChecklist(inspection.checklist || { vesselColor: false, maritimeClearance: false, coastGuardClearance: false, gearRegulations: false, noIllegalMods: false });
            setInspectorNotes(inspection.inspectorNotes || "");
            setPhotos([]);
            setSubmittedFeeSummary(inspection.feeSummary || null);

            const registration = allRegistrations.find(r => r.id === inspection.registrationId);
            if (registration) {
                const isVessel = registration.type === 'Vessel';
                
                let detailsToParse = isVessel ? registration.vesselDetails : registration.fishingGearDetails;
                let parsedDetails: Partial<Registration> = {};

                if (detailsToParse && detailsToParse !== 'N/A') {
                    if (isVessel) {
                        const pairs = detailsToParse.split(', ');
                        pairs.forEach(pair => {
                            const [key, ...valueParts] = pair.split(': ');
                            const value = valueParts.join(': ');
                            const keyMap: { [key:string]: keyof Registration } = {
                                'Name': 'vesselName', 'Type': 'vesselType', 'HP': 'horsePower', 'Make': 'engineMake', 'S/N': 'engineSerialNumber', 
                                'GT': 'grossTonnage', 'L': 'length', 'B': 'breadth', 'D': 'depth', 'Place Built': 'placeBuilt', 'Material': 'materialUsed',
                                'Home Port': 'homePort', 'MFVR NO': 'mfvrNo', 'SSENS NO': 'ssensNo', 'MG Clearance NO': 'mgClearanceNo'
                            };
                            const mappedKey = keyMap[key];
                            if (mappedKey) {
                                parsedDetails[mappedKey] = value as any;
                            }
                        });
                    } else { // Gear
                        const typeMatch = detailsToParse.match(/Type: (.*?)(, Specs:|$)/);
                        const specsMatch = detailsToParse.match(/Specs: (.*)/);
                        if (typeMatch) parsedDetails.gearType = typeMatch[1].trim();
                        if (specsMatch) parsedDetails.specifications = specsMatch[1].trim();
                    }
                }
                
                // Also assign top-level properties from registration
                parsedDetails = {
                    ...parsedDetails,
                    vesselName: registration.vesselName !== 'N/A' ? registration.vesselName : parsedDetails.vesselName,
                    gearType: registration.gearType !== 'N/A' ? registration.gearType : parsedDetails.gearType,
                    specifications: registration.specifications || parsedDetails.specifications,
                    horsePower: registration.horsePower || parsedDetails.horsePower,
                    engineMake: registration.engineMake || parsedDetails.engineMake,
                    engineSerialNumber: registration.engineSerialNumber || parsedDetails.engineSerialNumber,
                    length: registration.length || parsedDetails.length,
                    breadth: registration.breadth || parsedDetails.breadth,
                    depth: registration.depth || parsedDetails.depth,
                    placeBuilt: registration.placeBuilt || parsedDetails.placeBuilt,
                    materialUsed: registration.materialUsed || parsedDetails.materialUsed,
                    homePort: registration.homePort || parsedDetails.homePort,
                    mfvrNo: registration.mfvrNo || parsedDetails.mfvrNo,
                    ssensNo: registration.ssensNo || parsedDetails.ssensNo,
                    mgClearanceNo: registration.mgClearanceNo || parsedDetails.mgClearanceNo,
                };
                
                setEditableRegDetails(parsedDetails);
            }
        }
    };

    const currentRegistration = useMemo(() => {
        return allRegistrations.find(r => r.id === selectedInspectionToConduct?.registrationId);
    }, [selectedInspectionToConduct, allRegistrations]);


    const vesselChecklistItems = [
        { id: 'vesselColor', label: "Vessel follows standard color (white body, yellow waterline)" },
        { id: 'maritimeClearance', label: "Maritime Clearance presented" },
        { id: 'coastGuardClearance', label: "Coast Guard Clearance presented" },
        { id: 'noIllegalMods', label: "No illegal modifications found" }
    ] as const;
    
    const gearChecklistItems = [
        { id: 'gearRegulations', label: "Gear/s follow/s standard regulations" },
        { id: 'noIllegalMods', label: "No illegal modifications found" }
    ] as const;

    const handlePhotoUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
        if (event.target.files) {
            setPhotos(prev => [...prev, ...Array.from(event.target.files!)]);
        }
    };

    const removePhoto = (index: number) => {
        setPhotos(prev => prev.filter((_, i) => i !== index));
    };

    const handleDeleteInspection = async (inspectionId: string) => {
        if (!user || !userData) return;
        try {
            await deleteDoc(doc(db, "inspections", inspectionId));
            await createAuditLog(user.uid, userData.displayName, 'ADMIN_INSPECTION_DELETED', inspectionId);
            toast({ title: "Inspection Deleted" });
        } catch (error) {
            toast({ variant: "destructive", title: "Error", description: "Could not delete inspection." });
        }
    };

    const handleRegDetailChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const { name, value } = e.target;
        setEditableRegDetails(prev => ({ ...prev, [name]: value }));
    };

    const handleSaveRegistrationDetails = async () => {
        if (!selectedInspectionToConduct) return;
        
        const registration = allRegistrations.find(r => r.id === selectedInspectionToConduct.registrationId);
        if (!registration) {
            toast({ variant: "destructive", title: "Error", description: `Could not find registration for ID ${selectedInspectionToConduct.registrationId}` });
            return;
        }

        const regRef = doc(db, registration.id.startsWith('REN-') ? 'licenseRenewals' : 'registrations', registration.id);

        let updatedRegData: Partial<Registration> = { ...editableRegDetails };
        
        // Sanitize data to prevent saving 'undefined'
        const sanitizedData: { [key: string]: any } = {};
        for (const key in updatedRegData) {
            if (updatedRegData[key as keyof typeof updatedRegData] !== undefined) {
                sanitizedData[key] = updatedRegData[key as keyof typeof updatedRegData];
            } else {
                sanitizedData[key] = ''; // Replace undefined with empty string
            }
        }
        
        if (registration.type === 'Vessel') {
            sanitizedData.vesselDetails = `Name: ${sanitizedData.vesselName || ''}, Type: ${sanitizedData.vesselType || ''}, HP: ${sanitizedData.horsePower || ''}, Make: ${sanitizedData.engineMake || ''}, S/N: ${sanitizedData.engineSerialNumber || ''}, GT: ${sanitizedData.grossTonnage || ''}, L: ${sanitizedData.length || ''}, B: ${sanitizedData.breadth || ''}, D: ${sanitizedData.depth || ''}, Place Built: ${sanitizedData.placeBuilt || ''}, Material: ${sanitizedData.materialUsed || ''}, Home Port: ${sanitizedData.homePort || ''}, MFVR NO: ${sanitizedData.mfvrNo || ''}, SSENS NO: ${sanitizedData.ssensNo || ''}, MG Clearance NO: ${sanitizedData.mgClearanceNo || ''}`;
        } else {
            sanitizedData.fishingGearDetails = `Type: ${sanitizedData.gearType || ''}, Specs: ${sanitizedData.specifications || ''}`;
        }
        
        try {
            await updateDoc(regRef, sanitizedData);
            toast({
                title: "Registration Details Saved",
                description: `Changes for ${registration.id} have been saved.`,
            });
            setIsEditingDetails(false);
        } catch (error) {
            console.error("Error saving registration details: ", error);
            toast({ variant: "destructive", title: "Error", description: "Could not save registration details." });
        }
    };

    const handleSubmitInspection = async () => {
        if (!selectedInspectionToConduct || !user || !userData) {
            toast({
                variant: "destructive",
                title: t("No Inspection Selected"),
                description: t("Please select an inspection to conduct."),
            });
            return;
        }

        if (!inspectorName.trim()) {
            toast({
                variant: "destructive",
                title: "Inspector Name Required",
                description: "Please enter the inspector's name before submitting.",
            });
            return;
        }

        const registrationType = currentRegistration?.type;
        let isCompliant = false;

        if (registrationType === 'Vessel') {
            isCompliant = vesselChecklistItems.every(item => checklist[item.id as keyof Checklist]);
        } else if (registrationType === 'Gear') {
            isCompliant = gearChecklistItems.every(item => checklist[item.id as keyof Checklist]);
        }


        // Upload photos to Firebase Storage
        const photoUploads = photos.map(async (photo) => {
            const compressedPhoto = await compressImage(photo);
            const photoRef = ref(storage, `inspections/${selectedInspectionToConduct.id}/${compressedPhoto.name}`);
            await uploadBytes(photoRef, compressedPhoto);
            const url = await getDownloadURL(photoRef);
            return { name: compressedPhoto.name, url };
        });

        try {
            const uploadedPhotos = await Promise.all(photoUploads);
            
            await handleSaveRegistrationDetails(); // Save any pending registration detail changes

            const updatedData: Partial<Inspection> = {
                inspector: inspectorName,
                status: isCompliant ? 'Completed' : 'Flagged',
                checklist,
                inspectorNotes,
                photos: uploadedPhotos,
                feeSummary: submittedFeeSummary,
            };
        
            const inspectionRef = doc(db, "inspections", selectedInspectionToConduct.id);
            await updateDoc(inspectionRef, updatedData);
            
            if (isCompliant) {
                await createAuditLog(user.uid, userData.displayName, 'ADMIN_INSPECTION_COMPLETED', selectedInspectionToConduct.id, { notes: inspectorNotes });
            } else {
                await createAuditLog(user.uid, userData.displayName, 'ADMIN_INSPECTION_FLAGGED', selectedInspectionToConduct.id, { notes: inspectorNotes });
            }

            const fullyUpdatedInspection = { ...selectedInspectionToConduct, ...updatedData };
            setSelectedInspectionForDetails(fullyUpdatedInspection);

            toast({
                title: t("Inspection Submitted"),
                description: t("The inspection for {vesselName} has been recorded.").replace('{vesselName}', selectedInspectionToConduct.vesselName),
            });

            setSelectedInspectionToConduct(null);
            setInspectorName("");
            setInspectorNotes("");
            setPhotos([]);
            setSubmittedFeeSummary(null);
            setChecklist({ vesselColor: false, maritimeClearance: false, coastGuardClearance: false, gearRegulations: false, noIllegalMods: false });
            setEditableRegDetails({});

        } catch (error) {
            console.error("Error submitting inspection: ", error);
            toast({ variant: "destructive", title: "Error", description: "Could not submit inspection." });
        }
    };

    const updateInspectionStatus = async (id: string, status: Inspection['status']) => {
        if (!user || !userData) return;
        try {
            await updateDoc(doc(db, "inspections", id), { status });
            await createAuditLog(user.uid, userData.displayName, 'ADMIN_INSPECTION_UPDATED', id, { newStatus: status });
            toast({ title: "Status Updated", description: `Inspection marked as ${status}.` });
        } catch (error) {
            toast({ variant: "destructive", title: "Error", description: "Could not update status." });
        }
    };
    
    const sortedInspections = useMemo(() => {
        let filtered = inspections;
        if (statusFilters.length > 0) {
            filtered = filtered.filter(insp => statusFilters.includes(insp.status));
        }

        if (inspectorFilters.length > 0) {
            filtered = filtered.filter(insp => inspectorFilters.includes(insp.inspector));
        }

        return filtered.sort((a, b) => {
            switch (sortOption) {
                case 'date-desc':
                    return new Date(b.scheduledDate).getTime() - new Date(a.scheduledDate).getTime();
                case 'date-asc':
                    return new Date(a.scheduledDate).getTime() - new Date(b.scheduledDate).getTime();
                case 'id-asc':
                    return a.registrationId.localeCompare(b.registrationId);
                case 'id-desc':
                    return b.registrationId.localeCompare(a.registrationId);
                default:
                    return new Date(b.scheduledDate).getTime() - new Date(a.scheduledDate).getTime();
            }
        });
    }, [inspections, statusFilters, sortOption, inspectorFilters]);

    const handleStatusFilterChange = (status: string) => {
        setStatusFilters((prev) =>
          prev.includes(status)
            ? prev.filter((s) => s !== status)
            : [...prev, status]
        );
    };

    const handleInspectorFilterChange = (inspector: string) => {
        setInspectorFilters((prev) =>
          prev.includes(inspector)
            ? prev.filter((b) => b !== inspector)
            : [...prev, inspector]
        );
    };

    const handleSendNotification = async (inspection: Inspection) => {
        if (!inspection) return;

        const isRenewal = inspection.registrationId.startsWith('REN-');
        const collectionName = isRenewal ? 'licenseRenewals' : 'registrations';
        const docRef = doc(db, collectionName, inspection.registrationId);
        const docSnap = await getDoc(docRef);
        const registration = docSnap.exists() ? { id: docSnap.id, ...docSnap.data() } as Registration : null;
        
        if (!registration) {
            toast({ variant: "destructive", title: "Error", description: "Registration not found for notification." });
            return;
        }

        const salutation = `Dear ${registration?.ownerName || 'User'},\n\n`;
        const signature = `\n\nThank you,\nLiSEAnsyado Admin`;
        let bodyMessage = "";
        
        if (inspection.status === 'Completed' && inspection.feeSummary) {
            bodyMessage = `Good news! Your inspection for "${inspection.vesselName}" (${inspection.registrationId}) was successful. Your payment due is Php ${inspection.feeSummary.total.toFixed(2)}. Please proceed to the Municipal Treasurer's Office to settle your payment.`;
        } else if (inspection.status === 'Completed') {
            bodyMessage = `Good news! Your inspection for vessel/gear "${inspection.vesselName}" (${inspection.registrationId}) conducted on ${format(inspection.scheduledDate, 'PPp')} was successful and marked as complete.`;
        } else if (inspection.status === 'Flagged') {
            bodyMessage = `This is to inform you that your inspection for vessel/gear "${inspection.vesselName}" (${inspection.registrationId}) conducted on ${format(inspection.scheduledDate, 'PPp')} has been flagged for the following reason: ${inspection.inspectorNotes || 'Please contact the office for details.'}. Please address the issue and schedule a re-inspection.`;
        } else {
            return;
        }

        const notificationMessage = `${salutation}${bodyMessage}${signature}`;
        
        try {
            await addDoc(collection(db, "notifications"), {
                userId: registration.email,
                date: new Date().toISOString(),
                title: "Inspection Update",
                message: notificationMessage,
                isRead: false,
                type: inspection.status === 'Completed' ? 'Success' : 'Alert'
            });
            toast({
                title: t("Notification Sent"),
                description: `Notification for ${inspection.vesselName} has been sent.`,
            });
        } catch (error) {
            toast({ variant: "destructive", title: "Error", description: "Failed to send notification." });
        }
    }
    
    const allFeeItems = Object.values(feeCategories).flat();
    const selectedFeeItems = allFeeItems.filter(item => selectedFees[item.item]);
    const isChecklistComplete = currentRegistration?.type === 'Vessel' 
        ? vesselChecklistItems.every(item => checklist[item.id as keyof Checklist])
        : gearChecklistItems.every(item => checklist[item.id as keyof Checklist]);

  return (
    <Dialog>
    <div className="flex-1 space-y-4 p-4 md:p-8 pt-6">
      
      <div className="grid md:grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="order-2 lg:order-1 lg:col-span-2">
            <Card>
                <CardHeader>
                    <div className="space-y-4">
                        <div>
                            <CardTitle>{t("Inspection Schedule")}</CardTitle>
                            <CardDescription>{t("Manage upcoming and past inspections.")}</CardDescription>
                        </div>
                        <div className="flex flex-wrap gap-2">
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button variant="outline" className="gap-1">
                                        <ListFilter className="h-4 w-4" />
                                        <span>{t("Filter by Status")}</span>
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                    <DropdownMenuLabel>{t("Filter by Status")}</DropdownMenuLabel>
                                    {(['Scheduled', 'Completed', 'Flagged', 'Pending'] as const).map(status => (
                                        <DropdownMenuCheckboxItem
                                            key={status}
                                            checked={statusFilters.includes(status)}
                                            onCheckedChange={() => handleStatusFilterChange(status)}
                                        >
                                            {t(status)}
                                        </DropdownMenuCheckboxItem>
                                    ))}
                                </DropdownMenuContent>
                            </DropdownMenu>
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button variant="outline" className="gap-1">
                                        <User className="h-4 w-4" />
                                        <span>{t("Inspector")}</span>
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                    <DropdownMenuLabel>{t("Filter by Inspector")}</DropdownMenuLabel>
                                    {inspectorsList.map(inspector => (
                                        <DropdownMenuCheckboxItem
                                            key={inspector.id}
                                            checked={inspectorFilters.includes(inspector.name)}
                                            onCheckedChange={() => handleInspectorFilterChange(inspector.name)}
                                        >
                                            {t(inspector.name)}
                                        </DropdownMenuCheckboxItem>
                                    ))}
                                </DropdownMenuContent>
                            </DropdownMenu>
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button variant="outline" className="gap-1">
                                        <ArrowUpDown className="h-4 w-4" />
                                        <span>{t("Arrange by")}</span>
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                    <DropdownMenuLabel>{t("Sort by")}</DropdownMenuLabel>
                                    <DropdownMenuItem onSelect={() => setSortOption('date-desc')}>{t("Date: Newest")}</DropdownMenuItem>
                                    <DropdownMenuItem onSelect={() => setSortOption('date-asc')}>{t("Date: Oldest")}</DropdownMenuItem>
                                    <DropdownMenuItem onSelect={() => setSortOption('id-asc')}>{t("ID: A-Z")}</DropdownMenuItem>
                                    <DropdownMenuItem onSelect={() => setSortOption('id-desc')}>{t("ID: Z-A")}</DropdownMenuItem>
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </div>
                    </div>
                </CardHeader>
                <CardContent>
                <div className="rounded-md border overflow-x-auto">
                    <Table>
                        <TableHeader>
                        <TableRow>
                            <TableHead>{t("Vessel/Gear")}</TableHead>
                            <TableHead>{t("Inspector")}</TableHead>
                            <TableHead>{t("Date")}</TableHead>
                            <TableHead>{t("Status")}</TableHead>
                            <TableHead>{t("Actions")}</TableHead>
                        </TableRow>
                        </TableHeader>
                        <TableBody>
                        {sortedInspections.map((inspection) => (
                            <TableRow key={inspection.id}>
                            <TableCell className="font-medium">
                                {inspection.vesselName}
                                <div className="text-xs text-muted-foreground">{inspection.registrationId}</div>
                            </TableCell>
                            <TableCell>{inspection.inspector}</TableCell>
                            <TableCell>{format(inspection.scheduledDate, 'PPp')}</TableCell>
                            <TableCell>
                                <Badge variant={inspection.status === 'Flagged' ? 'destructive' : inspection.status === 'Completed' ? 'default' : 'outline'}>{t(inspection.status)}</Badge>
                            </TableCell>
                            <TableCell>
                                <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button aria-haspopup="true" size="icon" variant="ghost">
                                    <MoreHorizontal className="h-4 w-4" />
                                    <span className="sr-only">{t("Toggle menu")}</span>
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                    <DropdownMenuLabel>{t("Actions")}</DropdownMenuLabel>
                                    <DialogTrigger asChild>
                                        <DropdownMenuItem onSelect={() => setSelectedInspectionForDetails(inspection)} disabled={!inspection.checklist}>
                                            {t("View Details")}
                                        </DropdownMenuItem>
                                    </DialogTrigger>
                                    <DropdownMenuItem onSelect={() => updateInspectionStatus(inspection.id, 'Completed')}>{t("Mark as Complete")}</DropdownMenuItem>
                                    <DropdownMenuItem onSelect={() => updateInspectionStatus(inspection.id, 'Flagged')}>{t("Flag Issue")}</DropdownMenuItem>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem className="text-destructive" onSelect={() => handleDeleteInspection(inspection.id)}>{t("Delete Inspection")}</DropdownMenuItem>
                                </DropdownMenuContent>
                                </DropdownMenu>
                            </TableCell>
                            </TableRow>
                        ))}
                        </TableBody>
                    </Table>
                </div>
                </CardContent>
            </Card>
        </div>
        <div className="order-1 lg:order-2 space-y-6">
            <Card>
                <CardHeader>
                    <CardTitle>{t("Inspection Form")}</CardTitle>
                    <CardDescription>{t("Fill out the form to conduct an inspection.")}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <Select onValueChange={handleSelectInspectionToConduct} value={selectedInspectionToConduct?.id || ''}>
                        <SelectTrigger>
                            <SelectValue placeholder={t("Select an inspection to conduct")} />
                        </SelectTrigger>
                        <SelectContent>
                            {scheduledInspections.map(insp => (
                                <SelectItem key={insp.id} value={insp.id}>
                                    {insp.vesselName} ({insp.registrationId})
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                    
                    {selectedInspectionToConduct && (
                        <>
                            <div className="space-y-2">
                                <Label htmlFor="inspector-name">{t("Inspector Name")}</Label>
                                <Input 
                                    id="inspector-name" 
                                    placeholder="Enter inspector's name"
                                    value={inspectorName}
                                    onChange={(e) => setInspectorName(e.target.value)}
                                />
                            </div>

                            <Collapsible open={isEditingDetails} onOpenChange={setIsEditingDetails}>
                                <CollapsibleTrigger asChild>
                                    <Button variant="outline" className="w-full">
                                        <Edit className="mr-2 h-4 w-4"/>
                                        Edit Registration Details
                                    </Button>
                                </CollapsibleTrigger>
                                <CollapsibleContent className="space-y-4 pt-4">
                                    {currentRegistration?.type === 'Vessel' ? (
                                        <>
                                            <div className="grid md:grid-cols-2 gap-4">
                                                <div className="space-y-2">
                                                    <Label htmlFor="vesselName">Vessel Name</Label>
                                                    <Input name="vesselName" value={editableRegDetails.vesselName || ''} onChange={handleRegDetailChange} />
                                                </div>
                                                <div className="space-y-2">
                                                    <Label htmlFor="vesselType">Vessel Type</Label>
                                                    <Input name="vesselType" value={editableRegDetails.vesselType || ''} onChange={handleRegDetailChange} />
                                                </div>
                                            </div>
                                            <div className="grid md:grid-cols-3 gap-4">
                                                <div className="space-y-2">
                                                    <Label htmlFor="horsePower">Horse Power</Label>
                                                    <Input name="horsePower" value={editableRegDetails.horsePower || ''} onChange={handleRegDetailChange} />
                                                </div>
                                                <div className="space-y-2">
                                                    <Label htmlFor="engineMake">Engine Make</Label>
                                                    <Input name="engineMake" value={editableRegDetails.engineMake || ''} onChange={handleRegDetailChange} />
                                                </div>
                                                <div className="space-y-2">
                                                    <Label htmlFor="engineSerialNumber">Engine S/N</Label>
                                                    <Input name="engineSerialNumber" value={editableRegDetails.engineSerialNumber || ''} onChange={handleRegDetailChange} />
                                                </div>
                                            </div>
                                            <div className="grid md:grid-cols-4 gap-4">
                                                <div className="space-y-2">
                                                    <Label htmlFor="grossTonnage">Gross Tonnage</Label>
                                                    <Input name="grossTonnage" value={editableRegDetails.grossTonnage || ''} readOnly />
                                                </div>
                                                <div className="space-y-2">
                                                    <Label htmlFor="length">Length</Label>
                                                    <Input name="length" value={editableRegDetails.length || ''} onChange={handleRegDetailChange} />
                                                </div>
                                                <div className="space-y-2">
                                                    <Label htmlFor="breadth">Breadth</Label>
                                                    <Input name="breadth" value={editableRegDetails.breadth || ''} onChange={handleRegDetailChange} />
                                                </div>
                                                <div className="space-y-2">
                                                    <Label htmlFor="depth">Depth</Label>
                                                    <Input name="depth" value={editableRegDetails.depth || ''} onChange={handleRegDetailChange} />
                                                </div>
                                            </div>
                                             <div className="grid md:grid-cols-2 gap-4">
                                                <div className="space-y-2">
                                                    <Label htmlFor="placeBuilt">Place Built</Label>
                                                    <Input name="placeBuilt" value={editableRegDetails.placeBuilt || ''} onChange={handleRegDetailChange} />
                                                </div>
                                                <div className="space-y-2">
                                                    <Label htmlFor="materialUsed">Material Used</Label>
                                                    <Input name="materialUsed" value={editableRegDetails.materialUsed || ''} onChange={handleRegDetailChange} />
                                                </div>
                                                 <div className="space-y-2">
                                                    <Label htmlFor="homePort">Home Port</Label>
                                                    <Input name="homePort" value={editableRegDetails.homePort || ''} onChange={handleRegDetailChange} />
                                                </div>
                                                <div className="space-y-2">
                                                    <Label htmlFor="mfvrNo">MFVR NO.</Label>
                                                    <Input name="mfvrNo" value={editableRegDetails.mfvrNo || ''} onChange={handleRegDetailChange} />
                                                </div>
                                                 <div className="space-y-2">
                                                    <Label htmlFor="ssensNo">SSENS NO.</Label>
                                                    <Input name="ssensNo" value={editableRegDetails.ssensNo || ''} onChange={handleRegDetailChange} />
                                                </div>
                                                <div className="space-y-2">
                                                    <Label htmlFor="mgClearanceNo">MG Clearance NO.</Label>
                                                    <Input name="mgClearanceNo" value={editableRegDetails.mgClearanceNo || ''} onChange={handleRegDetailChange} />
                                                </div>
                                            </div>
                                        </>
                                    ) : (
                                        <>
                                            <div className="space-y-2">
                                                <Label htmlFor="gearType">Gear Type</Label>
                                                <Input name="gearType" value={editableRegDetails.gearType || ''} onChange={handleRegDetailChange} />
                                            </div>
                                            <div className="space-y-2">
                                                <Label htmlFor="specifications">Specifications</Label>
                                                <Textarea name="specifications" value={editableRegDetails.specifications || ''} onChange={handleRegDetailChange} rows={3} />
                                            </div>
                                        </>
                                    )}
                                    <Button size="sm" className="w-full" onClick={handleSaveRegistrationDetails}>
                                        <Save className="mr-2 h-4 w-4"/>
                                        Save Details
                                    </Button>
                                </CollapsibleContent>
                            </Collapsible>

                            <div className="space-y-4 pt-4">
                                <div>
                                    <h4 className="font-medium text-sm mb-2">{t("Compliance Checklist")}</h4>
                                    <div className="space-y-2">
                                        {currentRegistration?.type === 'Vessel' && vesselChecklistItems.map(item => (
                                            <div key={item.id} className="flex items-center space-x-2">
                                                <Checkbox
                                                    id={item.id}
                                                    checked={checklist[item.id as keyof Checklist] || false}
                                                    onCheckedChange={(checked) => handleChecklistChange(item.id as keyof Checklist, !!checked)}
                                                />
                                                <Label htmlFor={item.id} className="text-sm font-normal">
                                                    {t(item.label)}
                                                </Label>
                                            </div>
                                        ))}
                                        {currentRegistration?.type === 'Gear' && gearChecklistItems.map(item => (
                                             <div key={item.id} className="flex items-center space-x-2">
                                                <Checkbox
                                                    id={item.id}
                                                    checked={checklist[item.id as keyof Checklist] || false}
                                                    onCheckedChange={(checked) => handleChecklistChange(item.id as keyof Checklist, !!checked)}
                                                />
                                                <Label htmlFor={item.id} className="text-sm font-normal">
                                                    {t(item.label)}
                                                </Label>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                                <div>
                                    <Label htmlFor="inspector-notes">{t("Inspector Notes")}</Label>
                                    <Textarea id="inspector-notes" placeholder={t("Type your notes here...")} value={inspectorNotes} onChange={(e) => setInspectorNotes(e.target.value)} />
                                </div>

                                <div>
                                    <input
                                        type="file"
                                        multiple
                                        accept="image/*"
                                        ref={fileInputRef}
                                        onChange={handlePhotoUpload}
                                        className="hidden"
                                    />
                                    <Button variant="outline" type="button" className="w-full" onClick={() => fileInputRef.current?.click()}>
                                        <Upload className="mr-2 h-4 w-4" /> {t("Upload Photos")}
                                    </Button>
                                    {photos.length > 0 && (
                                        <div className="mt-4 grid grid-cols-2 gap-2">
                                            {photos.map((photo, index) => (
                                                <div key={index} className="relative group">
                                                    <Image
                                                        src={URL.createObjectURL(photo)}
                                                        alt={`preview ${index}`}
                                                        width={100}
                                                        height={100}
                                                        className="w-full h-auto rounded-md object-cover"
                                                    />
                                                    <Button
                                                        variant="destructive"
                                                        size="icon"
                                                        className="absolute top-1 right-1 h-6 w-6 opacity-0 group-hover:opacity-100"
                                                        onClick={() => removePhoto(index)}
                                                    >
                                                        <X className="h-4 w-4" />
                                                    </Button>
                                                    <p className="text-xs text-muted-foreground truncate mt-1">{photo.name}</p>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                {submittedFeeSummary && (
                                    <div>
                                        <Separator className="my-4"/>
                                        <h4 className="font-medium text-sm mb-2">{t("Submitted Fee Summary")}</h4>
                                        <Card className="bg-muted/50">
                                            <CardContent className="p-4 space-y-2">
                                                {submittedFeeSummary.items.map(item => (
                                                     <div key={item.item} className="flex justify-between items-center text-sm">
                                                        <span>
                                                            {item.item}
                                                            {item.hasQuantity && item.quantity > 1 && (
                                                                <span className="text-muted-foreground text-xs ml-2"> (x{item.quantity})</span>
                                                            )}
                                                        </span>
                                                        <span>Php {(item.fee * item.quantity).toFixed(2)}</span>
                                                     </div>
                                                ))}
                                                <Separator/>
                                                <div className="flex justify-between items-center font-bold">
                                                    <span>TOTAL</span>
                                                    <span>Php {submittedFeeSummary.total.toFixed(2)}</span>
                                                </div>
                                            </CardContent>
                                        </Card>
                                    </div>
                                )}
                            </div>
                            
                            {isChecklistComplete && (
                                <Dialog open={isFeeDialogOpen} onOpenChange={(open) => {
                                    setIsFeeDialogOpen(open);
                                    if (!open) setFeeView('selection');
                                }}>
                                    <DialogTrigger asChild>
                                        <Button variant="secondary" className="w-full" disabled={!selectedInspectionToConduct}>
                                            <Receipt className="mr-2 h-4 w-4" /> Fees guideline
                                        </Button>
                                    </DialogTrigger>
                                    <DialogContent className="sm:max-w-2xl">
                                        <DialogHeader>
                                            <DialogTitle>Fees Guideline</DialogTitle>
                                            <DialogDescription>Select applicable fees to calculate the total amount.</DialogDescription>
                                        </DialogHeader>
                                        {feeView === 'selection' ? (
                                        <>
                                        <ScrollArea className="max-h-[60vh] p-1">
                                        <div className="space-y-6 p-1">
                                            {Object.entries({
                                                "VESSELS REGISTRATION FEE": feeCategories.vessels,
                                                "CERTIFICATES": feeCategories.certificates,
                                                "LICENSE FEE: Fishefolks using nets": feeCategories.nets,
                                                "LICENSE FEE: Fisherfolks Using Other Fishing Gears": feeCategories.otherGears,
                                                "LICENSE FEE: Fisherfolk using traps/gears": feeCategories.traps,
                                                "LICENSE FEE: Fisherfolks Using Hook and Line": feeCategories.hookAndLine,
                                            }).map(([category, items]) => {
                                                const isVesselCategory = category === "VESSELS REGISTRATION FEE" || category === "CERTIFICATES";
                                                const isGearCategory = category.startsWith("LICENSE FEE");
                                                const isDisabled = (currentRegistration?.type === 'Gear' && isVesselCategory) || (currentRegistration?.type === 'Vessel' && isGearCategory);

                                                return (
                                                <div key={category} className={cn(isDisabled && "opacity-50 pointer-events-none")}>
                                                    <h4 className="font-bold mb-2">{category}</h4>
                                                    <div className="divide-y">
                                                        {items.map(item => (
                                                            <div key={item.item} className="grid grid-cols-[auto,1fr,auto] items-center gap-x-4 p-2">
                                                                <Checkbox
                                                                    id={item.item}
                                                                    checked={selectedFees[item.item]}
                                                                    onCheckedChange={(checked) => handleFeeSelection(item.item, !!checked)}
                                                                    disabled={isDisabled}
                                                                />
                                                                <div className="flex flex-col">
                                                                    <Label htmlFor={item.item}>{item.item}</Label>
                                                                     <div className="sm:hidden text-primary font-medium">Php {item.fee.toFixed(2)}</div>
                                                                </div>
                                                                 <div className="flex items-center gap-2 justify-self-end">
                                                                    {item.hasQuantity && (
                                                                        <div className="flex items-center gap-2">
                                                                            <Input 
                                                                                type="number" 
                                                                                className="w-20 h-8" 
                                                                                placeholder="Qty"
                                                                                value={feeQuantities[item.item] || ''}
                                                                                onChange={(e) => handleQuantityChange(item.item, e.target.value)}
                                                                                disabled={!selectedFees[item.item] || isDisabled}
                                                                            />
                                                                            <span className="text-xs text-muted-foreground">{item.unit}</span>
                                                                        </div>
                                                                    )}
                                                                    <div className="hidden sm:block text-right w-24">
                                                                        Php {item.fee.toFixed(2)}
                                                                    </div>
                                                                 </div>
                                                            </div>
                                                        ))}
                                                    </div>
                                                </div>
                                            )})}
                                        </div>
                                        </ScrollArea>
                                        <Separator />
                                        <div className="flex justify-between items-center p-4">
                                            <div className="font-bold text-lg">
                                                <span>TOTAL: </span>
                                                <span>Php {totalFee.toFixed(2)}</span>
                                            </div>
                                            <Button onClick={() => setFeeView('summary')}>Proceed</Button>
                                        </div>
                                        </>
                                        ) : (
                                        <div className="p-4">
                                            <h3 className="text-lg font-bold mb-4">Fee Summary</h3>
                                            <ScrollArea className="max-h-[50vh] p-1">
                                                <Table>
                                                    <TableHeader>
                                                        <TableRow>
                                                            <TableHead>Item</TableHead>
                                                            <TableHead className="text-right">Amount</TableHead>
                                                        </TableRow>
                                                    </TableHeader>
                                                    <TableBody>
                                                        {selectedFeeItems.map(item => (
                                                            <TableRow key={item.item}>
                                                                <TableCell>
                                                                    {item.item}
                                                                    {item.hasQuantity && feeQuantities[item.item] > 1 && (
                                                                        <span className="text-muted-foreground text-xs ml-2">
                                                                            (x{feeQuantities[item.item]} {item.unit})
                                                                        </span>
                                                                    )}
                                                                </TableCell>
                                                                <TableCell className="text-right">
                                                                    Php {(item.hasQuantity ? item.fee * (feeQuantities[item.item] || 1) : item.fee).toFixed(2)}
                                                                </TableCell>
                                                            </TableRow>
                                                        ))}
                                                    </TableBody>
                                                </Table>
                                            </ScrollArea>
                                            <Separator className="my-4"/>
                                            <div className="flex justify-between items-center font-bold text-lg">
                                                <span>TOTAL:</span>
                                                <span>Php {totalFee.toFixed(2)}</span>
                                            </div>
                                            <div className="flex justify-end gap-2 mt-4">
                                                <Button variant="outline" onClick={() => setFeeView('selection')}>
                                                    <ArrowLeft className="mr-2 h-4 w-4"/> Back
                                                </Button>
                                                <Button onClick={handleSubmitFees}>Submit Fees</Button>
                                            </div>
                                        </div>
                                        )}
                                    </DialogContent>
                                </Dialog>
                            )}
                            <Button className="w-full mt-2" disabled={!selectedInspectionToConduct} onClick={handleSubmitInspection}>
                                {t("Submit Inspection")}
                            </Button>
                        </>
                    )}
                </CardContent>
            </Card>
        </div>
      </div>
        <DialogContent className="sm:max-w-md">
            <DialogHeader>
                <DialogTitle>{t('Inspection Details')}</DialogTitle>
                <DialogDescription>{t("Review the submitted inspection form.")}</DialogDescription>
            </DialogHeader>
            <div className="space-y-4 max-h-[70vh] overflow-y-auto p-1 pr-4">
                <div className="grid grid-cols-2 gap-4">
                    <div>
                        <h4 className="font-medium text-sm mb-1">{t("Inspection Date")}</h4>
                        <p className="text-sm text-muted-foreground">{selectedInspectionForDetails ? format(selectedInspectionForDetails.scheduledDate, 'PPp') : 'N/A'}</p>
                    </div>
                     <div>
                        <h4 className="font-medium text-sm mb-1">{t("Inspector Name")}</h4>
                        <p className="text-sm text-muted-foreground">{selectedInspectionForDetails?.inspector || 'N/A'}</p>
                    </div>
                </div>
                <div>
                    <h4 className="font-medium text-sm mb-2">{t("Compliance Checklist")}</h4>
                    <div className="space-y-2">
                         {selectedInspectionForDetails?.checklist && (allRegistrations.find(r => r.id === selectedInspectionForDetails?.registrationId)?.type === 'Vessel' ? vesselChecklistItems : gearChecklistItems).map(item => (
                            <div key={item.id} className="flex items-center space-x-2">
                                <Checkbox
                                    id={`view-${item.id}`}
                                    checked={selectedInspectionForDetails.checklist![item.id as keyof Checklist]}
                                    disabled
                                />
                                <Label htmlFor={`view-${item.id}`} className="text-sm font-normal">
                                    {t(item.label)}
                                </Label>
                            </div>
                        ))}
                    </div>
                </div>
                <div>
                    <h4 className="font-medium text-sm mb-2">{t("Inspector Notes")}</h4>
                    {selectedInspectionForDetails?.inspectorNotes ? (
                        <p className="text-sm text-muted-foreground p-3 bg-muted rounded-md">{selectedInspectionForDetails.inspectorNotes}</p>
                    ) : (
                        <p className="text-sm text-muted-foreground">{t("No notes were provided for this inspection.")}</p>
                    )}
                </div>
                 <div>
                    <h4 className="font-medium text-sm mb-2">{t("Inspection Photos")}</h4>
                    {selectedInspectionForDetails?.photos && selectedInspectionForDetails.photos.length > 0 ? (
                        <div className="grid grid-cols-2 gap-2">
                            {selectedInspectionForDetails.photos.map((photo, index) => (
                                <div key={index} className="relative">
                                    <Image
                                        src={photo.url}
                                        alt={photo.name}
                                        width={200}
                                        height={200}
                                        className="w-full h-auto rounded-md object-cover"
                                    />
                                     <p className="text-xs text-muted-foreground truncate mt-1">{photo.name}</p>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <p className="text-sm text-muted-foreground">{t("No photos were uploaded for this inspection.")}</p>
                    )}
                </div>
                {selectedInspectionForDetails?.feeSummary && (
                    <div>
                        <h4 className="font-medium text-sm mb-2">{t("Fee Summary")}</h4>
                        <Card className="bg-muted/50">
                            <CardContent className="p-4 space-y-2">
                                {selectedInspectionForDetails.feeSummary.items.map(item => (
                                    <div key={item.item} className="flex justify-between items-center text-sm">
                                        <span>
                                            {item.item}
                                            {item.hasQuantity && item.quantity > 1 && (
                                                <span className="text-muted-foreground text-xs ml-2"> (x{item.quantity})</span>
                                            )}
                                        </span>
                                        <span>Php {(item.fee * item.quantity).toFixed(2)}</span>
                                    </div>
                                ))}
                                <Separator/>
                                <div className="flex justify-between items-center font-bold">
                                    <span>TOTAL</span>
                                    <span>Php {selectedInspectionForDetails.feeSummary.total.toFixed(2)}</span>
                                </div>
                            </CardContent>
                        </Card>
                    </div>
                )}
            </div>
        </DialogContent>
    </div>
    </Dialog>
  );
}

export default function AdminInspectionsPage() {
    return (
        <Suspense fallback={<div>Loading...</div>}>
            <AdminInspectionsPageContent />
        </Suspense>
    );
}

    
