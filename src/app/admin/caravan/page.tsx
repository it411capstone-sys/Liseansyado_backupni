
'use client';

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PlusCircle, MoreHorizontal, Edit, Trash2, Check, X, Wallet, Award, Ship, FileText, Upload, Save, ArrowLeft, Receipt, CalendarIcon, Eye, Printer, QrCode, ExternalLink, Loader2, ShieldX } from "lucide-react";
import { useTranslation } from "@/contexts/language-context";
import { useState, useEffect, useMemo, useRef } from "react";
import { collection, onSnapshot, addDoc, doc, updateDoc, deleteDoc, query, orderBy, setDoc, getDoc, where, getDocs } from "firebase/firestore";
import { db, storage } from "@/lib/firebase";
import { Registration, AuditLogAction, Fisherfolk, Inspection, Payment, License, Checklist, FeeSummary, feeCategories } from "@/lib/types";
import { useToast } from "@/hooks/use-toast";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/use-auth";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { RegistrationForm } from "@/components/fisherfolk/registration-form";
import FisherfolkRegisterDetailsPage from "@/app/fisherfolk/register/details/page";
import { z } from "zod";
import { ScrollArea } from "@/components/ui/scroll-area";
import { compressImage } from "@/lib/image-compression";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import Image from "next/image";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { LicenseTemplate } from "@/components/admin/license-template";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const createAuditLog = async (userId: string, userName: string, action: AuditLogAction, targetId: string, details?: any) => {
    try {
        await addDoc(collection(db, "auditLogs"), {
            timestamp: new Date(),
            userId: userId,
            userName: userName,
            action: action,
            target: {
                type: 'caravan',
                id: targetId,
            },
            details: details || {}
        });
    } catch (error) {
        console.error("Error writing audit log: ", error);
    }
};

const inspectorsList = [
    { name: 'Inspector Dela Cruz', id: 'insp-001' },
    { name: 'Inspector Reyes', id: 'insp-002' },
    { name: 'Inspector Santos', id: 'insp-003' },
    { name: 'Not Assigned', id: 'unassigned' },
];

type WorkflowStep = 'register' | 'inspect' | 'pay' | 'license' | 'viewRegistration' | 'viewReceipt';

function getStepFromStatus(status: Registration['status']): WorkflowStep {
    switch(status) {
        case 'Pending': return 'inspect';
        case 'Approved': return 'pay';
        case 'Paid': return 'license';
        default: return 'inspect'; // Default to inspect if licensed or rejected
    }
}

function WorkflowDialog({ registration: initialRegistration, onOpenChange, open, initialStep: initialStepFromProp }: { registration: Registration | null, onOpenChange: (open: boolean) => void, open: boolean, initialStep?: WorkflowStep }) {
    const { t } = useTranslation();
    const { user, userData } = useAuth();
    const { toast } = useToast();

    // Shared State
    const [currentStep, setCurrentStep] = useState<WorkflowStep>('register');
    const [registration, setRegistration] = useState<Registration | null>(initialRegistration);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [issuedLicense, setIssuedLicense] = useState<License | null>(null);
    
    // Registration State
    const [ownerInfo, setOwnerInfo] = useState<any | null>(null);
    const [regStep, setRegStep] = useState(1);

    // Inspection State
    const [inspection, setInspection] = useState<Inspection | null>(null);
    const [inspectionDate, setInspectionDate] = useState<Date>();
    const [checklist, setChecklist] = useState<Checklist>({ noIllegalMods: false });
    const [inspectorNotes, setInspectorNotes] = useState('');
    const [photos, setPhotos] = useState<File[]>([]);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [inspectorName, setInspectorName] = useState("");
    const [isEditingRegDetails, setIsEditingRegDetails] = useState(false);
    const [editableRegDetails, setEditableRegDetails] = useState<Partial<Registration>>({});
    
    // Fee Calculation State
    const [isFeeDialogOpen, setIsFeeDialogOpen] = useState(false);
    const [feeSummary, setFeeSummary] = useState<FeeSummary | null>(null);
    const [selectedFees, setSelectedFees] = useState<Record<string, boolean>>({});
    const [feeQuantities, setFeeQuantities] = useState<Record<string, number>>({});
    const [totalFee, setTotalFee] = useState(0);

    // Payment State
    const [orNumber, setOrNumber] = useState('');
    const [receiptPhoto, setReceiptPhoto] = useState<File | null>(null);
    const receiptFileRef = useRef<HTMLInputElement>(null);

    // License State
    const [isViewingLicense, setIsViewingLicense] = useState(false);
    const [isViewingQr, setIsViewingQr] = useState(false);
    const printableLicenseRef = useRef<HTMLDivElement>(null);
    const printableQrRef = useRef<HTMLDivElement>(null);

    const handlePrint = (printableRef: React.RefObject<HTMLDivElement>) => {
        const content = printableRef.current;
        if (content) {
            const printWindow = window.open('', '', 'height=800,width=800');
            if (printWindow) {
                printWindow.document.write('<html><head><title>Print</title>');
                const styles = Array.from(document.styleSheets)
                    .map(styleSheet => {
                        try {
                            return Array.from(styleSheet.cssRules).map(rule => rule.cssText).join('');
                        } catch (e) { return ''; }
                    }).join('');
                printWindow.document.write(`<style>${styles}</style></head><body>`);
                printWindow.document.write(content.innerHTML);
                printWindow.document.write('</body></html>');
                printWindow.document.close();
                printWindow.focus();
                setTimeout(() => {
                    printWindow.print();
                    printWindow.close();
                }, 500);
            }
        }
    };


    useEffect(() => {
        const fetchInspection = async (regId: string) => {
            const q = query(collection(db, 'inspections'), where('registrationId', '==', regId));
            const querySnapshot = await getDocs(q);
            if (!querySnapshot.empty) {
                const inspectionDoc = querySnapshot.docs[0];
                const inspData = {id: inspectionDoc.id, ...inspectionDoc.data()} as Inspection;
                setInspection(inspData);
                setFeeSummary(inspData.feeSummary || null);
            } else {
                 setInspection(null);
                 setFeeSummary(null);
            }
        };

        const fetchLicense = async (regId: string) => {
            const q = query(collection(db, 'caravan_licenses'), where('registrationId', '==', regId));
            const querySnapshot = await getDocs(q);
            if (!querySnapshot.empty) {
                const licenseDoc = querySnapshot.docs[0];
                setIssuedLicense({id: licenseDoc.id, ...licenseDoc.data()} as License);
            }
        };

        setRegistration(initialRegistration);
        if (initialRegistration) {
            const step = initialStepFromProp || getStepFromStatus(initialRegistration.status);
            setCurrentStep(step);
            setEditableRegDetails(initialRegistration);
            fetchInspection(initialRegistration.id);
            if (initialRegistration.status === 'Licensed' || step === 'license') {
                fetchLicense(initialRegistration.id);
            }
        } else {
            setCurrentStep('register');
            setRegStep(1);
            setOwnerInfo(null);
            setEditableRegDetails({});
            setInspection(null);
            setFeeSummary(null);
            setIssuedLicense(null);
        }
    }, [initialRegistration, initialStepFromProp, open]);
    
     useEffect(() => {
        if (registration && registration !== initialRegistration) {
            setEditableRegDetails(registration);
        }
    }, [registration, initialRegistration]);

    useEffect(() => {
        async function fetchLicenseAndTransition(reg: Registration) {
            const q = query(collection(db, 'caravan_licenses'), where('registrationId', '==', reg.id));
            const querySnapshot = await getDocs(q);
            if (!querySnapshot.empty) {
                const licenseDoc = querySnapshot.docs[0];
                setIssuedLicense({ id: licenseDoc.id, ...licenseDoc.data() } as License);
            } else if (reg.status === 'Paid') {
                await handleIssueLicense();
            }
        }

        if (currentStep === 'license' && registration && !issuedLicense) {
            fetchLicenseAndTransition(registration);
        }
    }, [currentStep, registration, issuedLicense]);

    const handleNextRegStep = (values: any) => {
        setOwnerInfo(values);
        setRegStep(2);
    };

    const handleRegistrationComplete = (newRegistration: Registration) => {
        setRegistration(newRegistration);
        setCurrentStep('inspect');
    }
    
    // --- Inspection Handlers ---

    const handleSaveRegistrationDetails = async () => {
        if (!registration) return;
        const regRef = doc(db, "caravan", registration.id);
        
        let updatedRegData: Partial<Registration> = { ...editableRegDetails };
        
        const sanitizedData: { [key: string]: any } = {};
        for (const key in updatedRegData) {
            if (updatedRegData[key as keyof typeof updatedRegData] !== undefined) {
                sanitizedData[key] = updatedRegData[key as keyof typeof updatedRegData];
            } else {
                sanitizedData[key] = ''; 
            }
        }
        
        try {
            await updateDoc(regRef, sanitizedData);
            setRegistration(prev => prev ? {...prev, ...sanitizedData} : null);
            toast({
                title: "Registration Details Saved",
                description: `Changes for ${registration.id} have been saved.`,
            });
            setIsEditingRegDetails(false);
        } catch (error) {
            console.error("Error saving registration details: ", error);
            toast({ variant: "destructive", title: "Error", description: "Could not save registration details." });
        }
    };
    
    const handleRegDetailChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const { name, value } = e.target;
        setEditableRegDetails(prev => ({ ...prev, [name]: value }));
    };

    const calculateTotalFee = (currentSelectedFees: Record<string, boolean>, currentQuantities: Record<string, number>) => {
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

    const handleSubmitFees = () => {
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
        setFeeSummary(summary);
        toast({ title: "Fees Calculated", description: `Total fee is Php ${summary.total.toFixed(2)}`});
        setIsFeeDialogOpen(false);
    };

    const handleChecklistChange = (key: keyof typeof checklist, value: boolean) => {
        setChecklist(prev => ({ ...prev, [key]: value }));
    };

    const handlePhotoUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
        if (event.target.files) {
            setPhotos(prev => [...prev, ...Array.from(event.target.files!)]);
        }
    };
    
    const removePhoto = (index: number) => {
        setPhotos(prev => prev.filter((_, i) => i !== index));
    };

    const handleInspectionSubmit = async () => {
        if (!user || !userData || !registration) return;
        setIsSubmitting(true);
        const isCompliant = Object.values(checklist).every(Boolean);
        const newStatus: Registration['status'] = isCompliant ? 'Approved' : 'Rejected';

        try {
            const photoUploads = photos.map(async (photo) => {
                const compressedPhoto = await compressImage(photo);
                const photoRef = ref(storage, `caravan_receipts/${registration.id}/${compressedPhoto.name}`);
                await uploadBytes(photoRef, compressedPhoto);
                const url = await getDownloadURL(photoRef);
                return { name: compressedPhoto.name, url };
            });
            const uploadedPhotos = await Promise.all(photoUploads);

            let inspectionId = inspection?.id;
            const inspectionData: Omit<Inspection, 'id'> = {
                registrationId: registration.id,
                vesselName: registration.vesselName || registration.gearType,
                date: inspectionDate ? format(inspectionDate, 'yyyy-MM-dd') : new Date(),
                inspector: inspectorName,
                notes: inspectorNotes,
                checklist,
                photos: uploadedPhotos,
                feeSummary,
                status: isCompliant ? 'Completed' : 'Flagged'
            };

            if (inspectionId) {
                await updateDoc(doc(db, 'inspections', inspectionId), inspectionData);
            } else {
                const newInspDoc = await addDoc(collection(db, 'inspections'), inspectionData);
                inspectionId = newInspDoc.id;
            }

            await updateDoc(doc(db, "caravan", registration.id), { 
                status: newStatus,
                history: [...registration.history, { action: `Inspection ${isCompliant ? 'Passed' : 'Failed'}`, date: new Date().toISOString(), actor: inspectorName || userData.displayName }],
            });

            await createAuditLog(user.uid, userData.displayName, isCompliant ? 'ADMIN_INSPECTION_COMPLETED' : 'ADMIN_INSPECTION_FLAGGED', registration.id, { notes: inspectorNotes });
            
            toast({ title: "Inspection Submitted", description: `Registration marked as ${newStatus}` });
            setRegistration(prev => prev ? {...prev, status: newStatus} : null);
            
            if (isCompliant) {
                setCurrentStep('pay');
            } else {
                onOpenChange(false); // Close if rejected
            }
        } catch (error) {
            toast({ variant: 'destructive', title: 'Error', description: "Could not submit inspection." });
        } finally {
            setIsSubmitting(false);
        }
    };
    
    // --- Payment & License Handlers ---

    const handlePaymentSubmit = async () => {
        if (!user || !userData || !registration) return;
        setIsSubmitting(true);
        
        try {
            let receiptUrl: string | null = null;
            if (receiptPhoto) {
                const compressedPhoto = await compressImage(receiptPhoto);
                const photoRef = ref(storage, `caravan_receipts/${registration.id}/${compressedPhoto.name}`);
                await uploadBytes(photoRef, compressedPhoto);
                receiptUrl = await getDownloadURL(photoRef);
            }
            
            const updates: Partial<Registration> & { paymentDetails?: any } = {
                status: 'Paid',
                history: [...registration.history, { action: 'Payment Verified', date: new Date().toISOString(), actor: userData.displayName }],
            };
            
            if (orNumber || receiptUrl) {
                updates.paymentDetails = {
                    orNumber: orNumber,
                    date: new Date().toISOString(),
                    receiptUrl: receiptUrl,
                };
            }

            await updateDoc(doc(db, "caravan", registration.id), updates);
            await createAuditLog(user.uid, userData.displayName, 'MAO_PAYMENT_VERIFIED', registration.id, { orNumber });
            toast({ title: "Payment Verified", description: `Registration ${registration.id} marked as Paid.` });
            setRegistration(prev => prev ? {...prev, status: 'Paid'} : null);
            setCurrentStep('license');
        } catch (error) {
             console.error("Payment submission error:", error);
             toast({ variant: 'destructive', title: 'Error', description: "Could not verify payment." });
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleIssueLicense = async () => {
        if (!user || !userData || !registration || issuedLicense) return;
        setIsSubmitting(true);
        try {
            const licenseId = `LIC-CARAVAN-${registration.id.replace(/[^a-zA-Z0-9]/g, '')}`;
            const newLicense: License = {
                id: licenseId,
                registrationId: registration.id,
                name: registration.ownerName,
                type: registration.type,
                issueDate: format(new Date(), "yyyy-MM-dd"),
                expiryDate: format(new Date(new Date().getFullYear(), 11, 31), "yyyy-MM-dd"),
                status: 'Active',
                ownerEmail: registration.email,
                address: registration.address,
                contact: registration.contact
            };
            await setDoc(doc(db, "caravan_licenses", licenseId), newLicense);
             await updateDoc(doc(db, "caravan", registration.id), {
                status: 'Licensed',
                history: [...registration.history, { action: 'License Issued', date: new Date().toISOString(), actor: userData.displayName }],
            });
            await createAuditLog(user.uid, userData.displayName, 'ADMIN_LICENSE_ISSUED', registration.id, { licenseId, context: 'caravan' });
            setIssuedLicense(newLicense);
            setRegistration(prev => prev ? {...prev, status: 'Licensed'} : null);
            toast({ title: "License Issued", description: `License ${licenseId} has been created.` });
        } catch (error) {
            toast({ variant: 'destructive', title: 'Error', description: "Could not issue license." });
        } finally {
            setIsSubmitting(false);
        }
    };
    
    // --- Render Functions ---

    const renderInspectionStep = () => {
        const isVessel = registration?.type === 'Vessel';
        const isChecklistComplete = Object.values(checklist).every(Boolean);

        return (
        <div className="space-y-4">
            <h3 className="font-semibold text-lg">Inspection for {registration?.vesselName || registration?.gearType}</h3>
            
            <div className="grid md:grid-cols-2 gap-4">
                <div className="space-y-2">
                    <Label htmlFor="inspector-name">{t("Inspector Name")}</Label>
                    <Select onValueChange={setInspectorName} value={inspectorName}>
                        <SelectTrigger id="inspector-name">
                            <SelectValue placeholder="Assign Inspector" />
                        </SelectTrigger>
                        <SelectContent>
                            {inspectorsList.map(inspector => (
                                <SelectItem key={inspector.id} value={inspector.name}>{inspector.name}</SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
                <div className="space-y-2">
                    <Label>{t("Date of Inspection")}</Label>
                    <Popover>
                        <PopoverTrigger asChild>
                            <Button variant={"outline"} className={cn("w-full justify-start text-left font-normal", !inspectionDate && "text-muted-foreground")}>
                                <CalendarIcon className="mr-2 h-4 w-4" />
                                {inspectionDate ? format(inspectionDate, "PPP") : <span>Pick a date</span>}
                            </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0">
                            <Calendar mode="single" selected={inspectionDate} onSelect={setInspectionDate} initialFocus />
                        </PopoverContent>
                    </Popover>
                </div>
            </div>

            <Collapsible open={isEditingRegDetails} onOpenChange={setIsEditingRegDetails}>
                <CollapsibleTrigger asChild>
                    <Button variant="outline" className="w-full">
                        <Edit className="mr-2 h-4 w-4"/> Edit Registration Details
                    </Button>
                </CollapsibleTrigger>
                <CollapsibleContent className="space-y-4 pt-4">
                    {registration?.type === 'Vessel' ? (
                         <>
                            <div className="grid md:grid-cols-2 gap-4">
                                <div className="space-y-2"><Label htmlFor="vesselName">Vessel Name</Label><Input name="vesselName" value={editableRegDetails.vesselName || ''} onChange={handleRegDetailChange} /></div>
                                <div className="space-y-2"><Label htmlFor="vesselType">Vessel Type</Label><Input name="vesselType" value={editableRegDetails.vesselType || ''} onChange={handleRegDetailChange} /></div>
                            </div>
                            <div className="grid md:grid-cols-3 gap-4">
                                <div className="space-y-2"><Label htmlFor="horsePower">Horse Power</Label><Input name="horsePower" value={editableRegDetails.horsePower || ''} onChange={handleRegDetailChange} /></div>
                                <div className="space-y-2"><Label htmlFor="engineMake">Engine Make</Label><Input name="engineMake" value={editableRegDetails.engineMake || ''} onChange={handleRegDetailChange} /></div>
                                <div className="space-y-2"><Label htmlFor="engineSerialNumber">Engine S/N</Label><Input name="engineSerialNumber" value={editableRegDetails.engineSerialNumber || ''} onChange={handleRegDetailChange} /></div>
                            </div>
                             <div className="grid md:grid-cols-4 gap-4">
                                <div className="space-y-2"><Label htmlFor="grossTonnage">Gross Tonnage</Label><Input name="grossTonnage" value={editableRegDetails.grossTonnage || ''} readOnly /></div>
                                <div className="space-y-2"><Label htmlFor="length">Length</Label><Input name="length" value={editableRegDetails.length || ''} onChange={handleRegDetailChange} /></div>
                                <div className="space-y-2"><Label htmlFor="breadth">Breadth</Label><Input name="breadth" value={editableRegDetails.breadth || ''} onChange={handleRegDetailChange} /></div>
                                <div className="space-y-2"><Label htmlFor="depth">Depth</Label><Input name="depth" value={editableRegDetails.depth || ''} onChange={handleRegDetailChange} /></div>
                            </div>
                             <div className="grid md:grid-cols-2 gap-4">
                                <div className="space-y-2"><Label htmlFor="placeBuilt">Place Built</Label><Input name="placeBuilt" value={editableRegDetails.placeBuilt || ''} onChange={handleRegDetailChange} /></div>
                                <div className="space-y-2"><Label htmlFor="materialUsed">Material Used</Label><Input name="materialUsed" value={editableRegDetails.materialUsed || ''} onChange={handleRegDetailChange} /></div>
                                <div className="space-y-2"><Label htmlFor="homePort">Home Port</Label><Input name="homePort" value={editableRegDetails.homePort || ''} onChange={handleRegDetailChange} /></div>
                                <div className="space-y-2"><Label htmlFor="mfvrNo">MFVR NO.</Label><Input name="mfvrNo" value={editableRegDetails.mfvrNo || ''} onChange={handleRegDetailChange} /></div>
                                <div className="space-y-2"><Label htmlFor="ssensNo">SSENS NO.</Label><Input name="ssensNo" value={editableRegDetails.ssensNo || ''} onChange={handleRegDetailChange} /></div>
                                <div className="space-y-2"><Label htmlFor="mgClearanceNo">MG Clearance NO.</Label><Input name="mgClearanceNo" value={editableRegDetails.mgClearanceNo || ''} onChange={handleRegDetailChange} /></div>
                            </div>
                        </>
                    ) : (
                         <>
                            <div className="space-y-2"><Label htmlFor="gearType">Gear Type</Label><Input name="gearType" value={editableRegDetails.gearType || ''} onChange={handleRegDetailChange} /></div>
                            <div className="space-y-2"><Label htmlFor="specifications">Specifications</Label><Textarea name="specifications" value={editableRegDetails.specifications || ''} onChange={handleRegDetailChange} /></div>
                        </>
                    )}
                    <Button size="sm" className="w-full" onClick={handleSaveRegistrationDetails}>
                        <Save className="mr-2 h-4 w-4"/> Save Details
                    </Button>
                </CollapsibleContent>
            </Collapsible>

            <div className="space-y-4 pt-4">
                 <div>
                    <h4 className="font-medium text-sm mb-2">{t("Compliance Checklist")}</h4>
                    <div className="space-y-2">
                       {isVessel ? (
                           <>
                                <div className="flex items-center space-x-2"><Checkbox id="vesselColor" checked={checklist.vesselColor} onCheckedChange={(c) => handleChecklistChange('vesselColor', !!c)} /><Label htmlFor="vesselColor">Vessel follows standard color</Label></div>
                                <div className="flex items-center space-x-2"><Checkbox id="maritimeClearance" checked={checklist.maritimeClearance} onCheckedChange={(c) => handleChecklistChange('maritimeClearance', !!c)} /><Label htmlFor="maritimeClearance">Maritime Clearance presented</Label></div>
                                <div className="flex items-center space-x-2"><Checkbox id="coastGuardClearance" checked={checklist.coastGuardClearance} onCheckedChange={(c) => handleChecklistChange('coastGuardClearance', !!c)} /><Label htmlFor="coastGuardClearance">Coast Guard Clearance presented</Label></div>
                           </>
                       ) : (
                           <div className="flex items-center space-x-2"><Checkbox id="gearRegulations" checked={checklist.gearRegulations} onCheckedChange={(c) => handleChecklistChange('gearRegulations', !!c)} /><Label htmlFor="gearRegulations">Gear follows standard regulations</Label></div>
                       )}
                       <div className="flex items-center space-x-2"><Checkbox id="noIllegalMods" checked={checklist.noIllegalMods} onCheckedChange={(c) => handleChecklistChange('noIllegalMods', !!c)} /><Label htmlFor="noIllegalMods">No illegal modifications found</Label></div>
                    </div>
                </div>
                <div>
                    <Label htmlFor="inspector-notes">{t("Inspector Notes")}</Label>
                    <Textarea id="inspector-notes" placeholder={t("Type your notes here...")} value={inspectorNotes} onChange={(e) => setInspectorNotes(e.target.value)} />
                </div>
                 <div>
                    <input type="file" multiple accept="image/*" ref={fileInputRef} onChange={handlePhotoUpload} className="hidden" />
                    <Button variant="outline" type="button" className="w-full" onClick={() => fileInputRef.current?.click()}>
                        <Upload className="mr-2 h-4 w-4" /> {t("Upload Photos")}
                    </Button>
                    {photos.length > 0 && (
                        <div className="mt-4 grid grid-cols-2 gap-2">
                            {photos.map((photo, index) => (
                                <div key={index} className="relative group">
                                    <Image src={URL.createObjectURL(photo)} alt={`preview ${index}`} width={100} height={100} className="w-full h-auto rounded-md object-cover"/>
                                    <Button variant="destructive" size="icon" className="absolute top-1 right-1 h-6 w-6 opacity-0 group-hover:opacity-100" onClick={() => removePhoto(index)}>
                                        <X className="h-4 w-4" />
                                    </Button>
                                    <p className="text-xs text-muted-foreground truncate mt-1">{photo.name}</p>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            {isChecklistComplete && (
                 <Dialog open={isFeeDialogOpen} onOpenChange={setIsFeeDialogOpen}>
                    <DialogTrigger asChild>
                        <Button variant="secondary" className="w-full"><Receipt className="mr-2 h-4 w-4" /> Fees Guideline</Button>
                    </DialogTrigger>
                    <DialogContent className="sm:max-w-2xl">
                        <DialogHeader>
                            <DialogTitle>Fees Guideline</DialogTitle>
                            <DialogDescription>Select applicable fees to calculate the total amount.</DialogDescription>
                        </DialogHeader>
                        <ScrollArea className="max-h-[60vh]">
                            <div className="p-1">
                                {Object.entries({
                                    "VESSELS REGISTRATION FEE": feeCategories.vessels,
                                    "CERTIFICATES": feeCategories.certificates,
                                    "LICENSE FEE: Nets": feeCategories.nets,
                                    "LICENSE FEE: Other Gears": feeCategories.otherGears,
                                    "LICENSE FEE: Traps": feeCategories.traps,
                                    "LICENSE FEE: Hook and Line": feeCategories.hookAndLine,
                                }).map(([category, items]) => (
                                <div key={category}>
                                    <h4 className="font-bold mb-2">{category}</h4>
                                    <div className="divide-y">
                                    {items.map(item => (
                                        <div key={item.item} className="grid grid-cols-[auto,1fr,auto] items-center gap-x-4 p-2">
                                            <Checkbox id={item.item} checked={selectedFees[item.item]} onCheckedChange={(c) => handleFeeSelection(item.item, !!c)} />
                                            <Label htmlFor={item.item}>{item.item}</Label>
                                            <span>Php {item.fee.toFixed(2)}</span>
                                        </div>
                                    ))}
                                    </div>
                                </div>
                                ))}
                            </div>
                        </ScrollArea>
                        <div className="flex justify-between items-center p-4 border-t">
                            <div className="font-bold text-lg"><span>TOTAL: </span><span>Php {totalFee.toFixed(2)}</span></div>
                            <Button onClick={handleSubmitFees}>Submit Fees</Button>
                        </div>
                    </DialogContent>
                 </Dialog>
            )}

            {feeSummary && (
                <Card>
                    <CardHeader><CardTitle>Fee Summary</CardTitle></CardHeader>
                    <CardContent>
                        {feeSummary.items.map(item => <p key={item.item}>{item.item}: Php {item.fee * item.quantity}</p>)}
                        <Separator className="my-2"/>
                        <p className="font-bold">Total: Php {feeSummary.total.toFixed(2)}</p>
                    </CardContent>
                </Card>
            )}
            
            <Button onClick={handleInspectionSubmit} disabled={isSubmitting}>Proceed to Payment</Button>
        </div>
        );
    }
     const renderPaymentStep = () => (
        <div className="space-y-4">
            <h3 className="font-semibold text-lg">Payment Verification</h3>
            
            {feeSummary && (
                <Card>
                    <CardHeader><CardTitle>Fee Summary</CardTitle></CardHeader>
                    <CardContent>
                        {feeSummary.items.map(item => <p key={item.item}>{item.item}: Php {item.fee * item.quantity}</p>)}
                        <Separator className="my-2"/>
                        <p className="font-bold">Total: Php {feeSummary.total.toFixed(2)}</p>
                    </CardContent>
                </Card>
            )}
            
            <div className="space-y-2">
                <Label htmlFor="orNumber">OR Number</Label>
                <Input id="orNumber" value={orNumber} onChange={(e) => setOrNumber(e.target.value)} />
            </div>
             <div className="space-y-2">
                <Label htmlFor="receiptPhoto">Receipt Photo (Optional)</Label>
                <Input id="receiptPhoto" type="file" ref={receiptFileRef} onChange={(e) => setReceiptPhoto(e.target.files?.[0] || null)} />
            </div>
            <Button onClick={handlePaymentSubmit} disabled={isSubmitting}>Proceed to License</Button>
        </div>
    );
    const renderLicenseStep = () => {
        if (isSubmitting || !issuedLicense) {
            return (
                <div className="space-y-4 text-center p-8">
                    <Loader2 className="h-12 w-12 text-primary animate-spin mx-auto"/>
                    <h3 className="font-semibold text-lg">Generating License...</h3>
                    <p>Please wait while the license and QR code are being created.</p>
                </div>
            );
        }

        return (
            <div className="space-y-6 text-center">
                <div className="flex justify-center">
                    <div className="rounded-full bg-green-100 p-3">
                        <Check className="h-10 w-10 text-green-600" />
                    </div>
                </div>
                <div>
                    <h3 className="font-semibold text-lg">License Issued Successfully!</h3>
                    <p className="text-muted-foreground">The digital license is now available. You can view or print it.</p>
                </div>
                <div className="flex gap-4 justify-center">
                    <Button variant="outline" onClick={() => setIsViewingLicense(true)}>
                        <Eye className="mr-2 h-4 w-4" /> View E-License
                    </Button>
                    <Button variant="outline" onClick={() => setIsViewingQr(true)}>
                        <QrCode className="mr-2 h-4 w-4" /> View QR Code
                    </Button>
                </div>

                {/* Dialog for E-License */}
                <Dialog open={isViewingLicense} onOpenChange={setIsViewingLicense}>
                    <DialogContent className="max-w-4xl p-0">
                         <DialogHeader className="p-6 pb-0">
                            <DialogTitle>E-License</DialogTitle>
                        </DialogHeader>
                        <ScrollArea className="max-h-[90vh]">
                            <LicenseTemplate ref={printableLicenseRef} license={issuedLicense} registration={registration!} inspection={inspection} />
                        </ScrollArea>
                        <DialogFooter className="p-4 border-t no-print">
                             <Button onClick={() => handlePrint(printableLicenseRef)}><Printer className="mr-2 h-4 w-4"/>Print</Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>

                {/* Dialog for QR Code */}
                <Dialog open={isViewingQr} onOpenChange={setIsViewingQr}>
                    <DialogContent className="max-w-sm">
                        <DialogHeader>
                            <DialogTitle>Registration QR Code</DialogTitle>
                        </DialogHeader>
                         <div ref={printableQrRef}>
                            <div className="bg-white p-6 rounded-lg shadow-md text-black">
                                <h2 className="text-2xl font-bold text-center tracking-wider">SCAN HERE</h2>
                                <div className="bg-primary/10 p-4 rounded-lg mt-4">
                                    <Image 
                                        src={`https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(`${window.location.origin}/profile/${issuedLicense.registrationId}`)}&bgcolor=ffffff`}
                                        width={250} 
                                        height={250} 
                                        alt={`QR Code for ${issuedLicense.registrationId}`} 
                                        className="mx-auto"
                                    />
                                </div>
                                <div className="text-center mt-4">
                                    <p className="font-semibold text-lg">{issuedLicense.name}</p>
                                    <p className="text-sm text-muted-foreground">{issuedLicense.type} License</p>
                                    <p className="text-lg font-mono tracking-wider mt-1">{issuedLicense.id}</p>
                                </div>
                            </div>
                        </div>
                        <DialogFooter className="p-4 border-t no-print">
                            <Button onClick={() => handlePrint(printableQrRef)} className="w-full">
                                <Printer className="mr-2 h-4 w-4"/> Print QR Code
                            </Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>
            </div>
        );
    };

    const renderViewRegistrationStep = () => {
        if (!registration) {
            return <p>Loading registration details...</p>;
        }

        const detailItem = (label: string, value: string | undefined | null) => (
            value ? (
                <div>
                    <p className="text-sm font-semibold text-muted-foreground">{label}</p>
                    <p>{value}</p>
                </div>
            ) : null
        );

        return (
            <div className="space-y-6">
                <h3 className="font-semibold text-lg">Registration Details for {registration.id}</h3>
                
                <Card>
                    <CardHeader><CardTitle>Owner Information</CardTitle></CardHeader>
                    <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                        {detailItem("Name", registration.ownerName)}
                        {detailItem("Email", registration.email)}
                        {detailItem("Contact", registration.contact)}
                        {detailItem("Address", registration.address)}
                    </CardContent>
                </Card>

                {registration.type === 'Vessel' ? (
                    <Card>
                        <CardHeader><CardTitle>Vessel Details</CardTitle></CardHeader>
                        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                            {detailItem("Vessel Name", registration.vesselName)}
                            {detailItem("Vessel Type", registration.vesselType)}
                            {detailItem("Horse Power", registration.horsePower)}
                            {detailItem("Engine Make", registration.engineMake)}
                            {detailItem("Engine S/N", registration.engineSerialNumber)}
                            {detailItem("Gross Tonnage", registration.grossTonnage)}
                            {detailItem("Length", registration.length)}
                            {detailItem("Breadth", registration.breadth)}
                            {detailItem("Depth", registration.depth)}
                            {detailItem("Place Built", registration.placeBuilt)}
                            {detailItem("Material Used", registration.materialUsed)}
                            {detailItem("Home Port", registration.homePort)}
                            {detailItem("MFVR No.", registration.mfvrNo)}
                            {detailItem("SSENS No.", registration.ssensNo)}
                            {detailItem("MG Clearance No.", registration.mgClearanceNo)}
                        </CardContent>
                    </Card>
                ) : (
                    <Card>
                        <CardHeader><CardTitle>Gear Details</CardTitle></CardHeader>
                        <CardContent className="grid grid-cols-1 gap-4 text-sm">
                            {detailItem("Gear Type", registration.gearType)}
                            {detailItem("Specifications", registration.specifications)}
                        </CardContent>
                    </Card>
                )}
            </div>
        );
    };

     const renderViewReceiptStep = () => (
        <div className="space-y-4">
            <h3 className="font-semibold text-lg">E-Receipt for {registration?.id}</h3>
             {feeSummary ? (
                <Card>
                    <CardHeader><CardTitle>Fee Summary</CardTitle></CardHeader>
                    <CardContent>
                        {feeSummary.items.map(item => <p key={item.item}>{item.item}: Php {item.fee * item.quantity}</p>)}
                        <Separator className="my-2"/>
                        <p className="font-bold">Total: Php {feeSummary.total.toFixed(2)}</p>
                    </CardContent>
                </Card>
            ) : <p>No fee information available.</p>}
        </div>
    );

    const renderContent = () => {
        switch (currentStep) {
            case 'inspect': return renderInspectionStep();
            case 'pay': return renderPaymentStep();
            case 'license': return renderLicenseStep();
            case 'viewRegistration': return renderViewRegistrationStep();
            case 'viewReceipt': return renderViewReceiptStep();
            case 'register':
            default:
                return regStep === 1 ? 
                    <RegistrationForm onNext={handleNextRegStep} /> : 
                    <FisherfolkRegisterDetailsPage ownerInfo={ownerInfo} onBack={() => setRegStep(1)} onRegistrationComplete={handleRegistrationComplete} />;
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-4xl">
                 <DialogHeader>
                    <DialogTitle>On-site Registration Workflow</DialogTitle>
                    <DialogDescription>
                        Step-by-step process for a new registration.
                    </DialogDescription>
                </DialogHeader>
                <ScrollArea className="max-h-[80vh] p-6">
                    {renderContent()}
                </ScrollArea>
                 <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)}>
                        <Save className="mr-2 h-4 w-4" /> Save and Close
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}


export default function AdminCaravanPage() {
  const { t } = useTranslation();
  const { user, userData } = useAuth();
  const { toast } = useToast();
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [issuedLicenses, setIssuedLicenses] = useState<License[]>([]);
  const [selectedRegistration, setSelectedRegistration] = useState<Registration | null>(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [dialogInitialStep, setDialogInitialStep] = useState<WorkflowStep | undefined>();
  
  useEffect(() => {
    const qCaravan = query(collection(db, "caravan"), orderBy("registrationDate", "desc"));
    const unsubCaravan = onSnapshot(qCaravan, (snapshot) => {
        const caravanData: Registration[] = [];
        snapshot.forEach(doc => {
            caravanData.push({ id: doc.id, ...doc.data() } as Registration);
        });
        setRegistrations(caravanData);
    });

    const qLicenses = query(collection(db, "caravan_licenses"), orderBy("issueDate", "desc"));
    const unsubLicenses = onSnapshot(qLicenses, (snapshot) => {
        const licenseData: License[] = [];
        snapshot.forEach(doc => {
            licenseData.push({ id: doc.id, ...doc.data() } as License);
        });
        setIssuedLicenses(licenseData);
    });

    return () => {
        unsubCaravan();
        unsubLicenses();
    };
  }, []);
  
    const handleDelete = async (registrationId: string) => {
      if (!user || !userData) return;
      try {
          await deleteDoc(doc(db, "caravan", registrationId));
          await createAuditLog(user.uid, userData.displayName, 'ADMIN_REGISTRATION_DELETED', registrationId, { context: 'caravan' });
          toast({ title: "Registration Deleted" });
      } catch (error) {
          toast({ variant: 'destructive', title: 'Error deleting registration' });
      }
    }

    const handleRevokeLicense = async (regId: string) => {
        if (!user || !userData) return;
        const licenseQuery = query(collection(db, "caravan_licenses"), where("registrationId", "==", regId));
        const licenseSnapshot = await getDocs(licenseQuery);
        if (licenseSnapshot.empty) {
            toast({ variant: "destructive", title: "License Not Found" });
            return;
        }
        const licenseDoc = licenseSnapshot.docs[0];
        try {
            await updateDoc(doc(db, "caravan_licenses", licenseDoc.id), { status: 'Revoked' });
            await updateDoc(doc(db, "caravan", regId), { status: 'Rejected' });
            await createAuditLog(user.uid, userData.displayName, 'ADMIN_LICENSE_REVOKED', licenseDoc.id, { context: 'caravan' });
            toast({ title: "License Revoked" });
        } catch (error) {
            toast({ variant: 'destructive', title: 'Error revoking license' });
        }
    }
  
    const getStatusBadgeVariant = (status: Registration['status']) => {
        switch (status) {
            case 'Pending': return 'secondary';
            case 'Approved': return 'outline';
            case 'Paid': return 'default';
            case 'Licensed': return 'default';
            case 'Rejected': return 'destructive';
            default: return 'outline';
        }
    };

    const getLicenseStatusBadgeVariant = (status: License['status']) => {
        switch (status) {
            case 'Active': return 'default';
            case 'Expired': return 'destructive';
            case 'Revoked': return 'destructive';
            default: return 'outline';
        }
    };


  const handleOpenNewDialog = () => {
    setSelectedRegistration(null);
    setDialogInitialStep('register');
    setIsDialogOpen(true);
  }

  const handleOpenDialog = (reg: Registration, step?: WorkflowStep) => {
    setSelectedRegistration(reg);
    setDialogInitialStep(step);
    setIsDialogOpen(true);
  }

  return (
    <div className="flex-1 space-y-4 p-4 md:p-8 pt-6">
        <div className="flex items-center justify-between">
            <div>
                <h2 className="text-3xl font-bold tracking-tight flex items-center gap-2">
                    <Ship className="h-8 w-8"/> Caravan Registrations
                </h2>
                <p className="text-muted-foreground">On-site registration and licensing workflow.</p>
            </div>
            <Button onClick={handleOpenNewDialog}>
                <PlusCircle className="mr-2 h-4 w-4"/> Create new gear/vessel registration
            </Button>
        </div>
      
       <Card>
        <CardHeader>
          <CardTitle>{t("Registration List")}</CardTitle>
          <CardDescription>{t("List of all registrations processed during caravan events.")}</CardDescription>
        </CardHeader>
        <CardContent>
            <div className="rounded-md border">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Owner</TableHead>
                            <TableHead>Vessel/Gear</TableHead>
                            <TableHead>Type</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {registrations.map((reg) => (
                            <TableRow key={reg.id}>
                                <TableCell className="font-medium">{reg.ownerName}</TableCell>
                                <TableCell>{reg.vesselName !== 'N/A' ? reg.vesselName : reg.gearType}</TableCell>
                                <TableCell>{reg.type}</TableCell>
                                <TableCell>
                                     <Badge variant={getStatusBadgeVariant(reg.status)} className={cn(reg.status === 'Licensed' && 'bg-green-600 text-white')}>
                                        {t(reg.status)}
                                    </Badge>
                                </TableCell>
                                <TableCell className="text-right">
                                    {reg.status === 'Licensed' ? (
                                        <DropdownMenu>
                                            <DropdownMenuTrigger asChild>
                                                <Button size="sm" variant="ghost" className="h-8 w-8 p-0" onClick={(e) => e.stopPropagation()}>
                                                    <MoreHorizontal className="h-4 w-4" />
                                                </Button>
                                            </DropdownMenuTrigger>
                                            <DropdownMenuContent align="end">
                                                <DropdownMenuItem onSelect={() => handleOpenDialog(reg, 'viewRegistration')}>
                                                    <FileText className="mr-2 h-4 w-4" /> View Registration
                                                </DropdownMenuItem>
                                                 <DropdownMenuItem onSelect={() => handleOpenDialog(reg, 'viewReceipt')}>
                                                    <Receipt className="mr-2 h-4 w-4" /> View E-Receipt
                                                </DropdownMenuItem>
                                                <DropdownMenuItem onSelect={() => handleOpenDialog(reg, 'license')}>
                                                    <Award className="mr-2 h-4 w-4" /> View License
                                                </DropdownMenuItem>
                                                 <DropdownMenuItem onSelect={() => handleOpenDialog(reg, 'license')}>
                                                    <QrCode className="mr-2 h-4 w-4" /> View QR Code
                                                </DropdownMenuItem>
                                                <DropdownMenuSeparator />
                                                <AlertDialog>
                                                    <AlertDialogTrigger asChild>
                                                        <DropdownMenuItem className="text-destructive" onSelect={(e) => e.preventDefault()}>
                                                            <ShieldX className="mr-2 h-4 w-4" /> Revoke License
                                                        </DropdownMenuItem>
                                                    </AlertDialogTrigger>
                                                    <AlertDialogContent>
                                                        <AlertDialogHeader>
                                                            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                                                            <AlertDialogDescription>
                                                                This action will revoke the license and cannot be undone.
                                                            </AlertDialogDescription>
                                                        </AlertDialogHeader>
                                                        <AlertDialogFooter>
                                                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                                                            <AlertDialogAction onClick={() => handleRevokeLicense(reg.id)}>
                                                                Revoke
                                                            </AlertDialogAction>
                                                        </AlertDialogFooter>
                                                    </AlertDialogContent>
                                                </AlertDialog>
                                            </DropdownMenuContent>
                                        </DropdownMenu>
                                    ) : (
                                        <Button size="sm" variant="outline" onClick={() => handleOpenDialog(reg)}>
                                            Resume
                                        </Button>
                                    )}
                                </TableCell>
                            </TableRow>
                        ))}
                         {registrations.length === 0 && (
                            <TableRow>
                                <TableCell colSpan={5} className="h-24 text-center">
                                    No caravan registrations found. Create one to get started.
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
            </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Issued Caravan Licenses</CardTitle>
          <CardDescription>Licenses issued through the on-site caravan workflow.</CardDescription>
        </CardHeader>
        <CardContent>
            <div className="rounded-md border">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Owner</TableHead>
                            <TableHead>License ID</TableHead>
                            <TableHead>Type</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {issuedLicenses.map((license) => (
                             <TableRow key={license.id}>
                                <TableCell className="font-medium">{license.name}</TableCell>
                                <TableCell>{license.id}</TableCell>
                                <TableCell>{license.type}</TableCell>
                                <TableCell>
                                     <Badge variant={getLicenseStatusBadgeVariant(license.status)}>
                                        {t(license.status)}
                                    </Badge>
                                </TableCell>
                                <TableCell className="text-right">
                                    <Button variant="outline" size="sm">View</Button>
                                </TableCell>
                            </TableRow>
                        ))}
                         {issuedLicenses.length === 0 && (
                            <TableRow>
                                <TableCell colSpan={5} className="h-24 text-center">
                                    No licenses have been issued through the caravan workflow yet.
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
            </div>
        </CardContent>
      </Card>

      <WorkflowDialog 
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        registration={selectedRegistration}
        initialStep={dialogInitialStep}
      />
    </div>
  );
}

    
