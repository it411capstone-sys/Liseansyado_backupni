
'use client';

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PlusCircle, MoreHorizontal, Edit, Trash2, Check, X, Wallet, Award, Ship, FileText, Upload, Save, ArrowLeft, Receipt, CalendarIcon } from "lucide-react";
import { useTranslation } from "@/contexts/language-context";
import { useState, useEffect, useMemo, useRef } from "react";
import { collection, onSnapshot, addDoc, doc, updateDoc, deleteDoc, query, orderBy, setDoc } from "firebase/firestore";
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

const ownerInfoSchema = z.object({
  controlNo: z.string().optional(),
  fishrNo: z.string().optional(),
  rsbsaNo: z.string().optional(),
  date: z.string().optional(),
  ownerName: z.string().min(2, { message: "Owner name is required." }),
  email: z.string().email({ message: "Please enter a valid email address." }),
  contact: z.string().min(10, { message: "Please enter a valid contact number." }),
  address: z.string().optional(),
  outsiderAddress: z.string().optional(),
  isOutsider: z.boolean().default(false).optional(),
});

type OwnerInfoValues = z.infer<typeof ownerInfoSchema>;


function CreateCaravanRegistrationDialog({ onRegistrationCreated }: { onRegistrationCreated: () => void }) {
    const { t } = useTranslation();
    const [isOpen, setIsOpen] = useState(false);
    const [step, setStep] = useState(1);
    const [ownerInfo, setOwnerInfo] = useState<OwnerInfoValues | null>(null);

    const handleNext = (values: OwnerInfoValues) => {
        setOwnerInfo(values);
        setStep(2);
    };

    const handleBack = () => {
        setStep(1);
    };

    const handleOpenChange = (open: boolean) => {
        setIsOpen(open);
        if (!open) {
            // Reset state when dialog closes
            setStep(1);
            setOwnerInfo(null);
        }
    };
    
    return (
        <Dialog open={isOpen} onOpenChange={handleOpenChange}>
            <DialogTrigger asChild>
                <Button>
                    <PlusCircle className="mr-2 h-4 w-4"/> Create new gear/vessel registration
                </Button>
            </DialogTrigger>
            <DialogContent className="max-w-4xl">
                 <DialogHeader>
                    <DialogTitle>On-site Registration</DialogTitle>
                    <DialogDescription>
                        Complete the fisherfolk and asset details for this new registration.
                    </DialogDescription>
                </DialogHeader>
                 <ScrollArea className="max-h-[80vh] p-6">
                    {step === 1 && <RegistrationForm onNext={handleNext} />}
                    {step === 2 && ownerInfo && <FisherfolkRegisterDetailsPage ownerInfo={ownerInfo} onBack={handleBack} />}
                 </ScrollArea>
            </DialogContent>
        </Dialog>
    )
}

function WorkflowDialogs({ registration, onUpdate }: { registration: Registration | null, onUpdate: () => void }) {
    const { t } = useTranslation();
    const { user, userData } = useAuth();
    const { toast } = useToast();

    // Shared State
    const [isSubmitting, setIsSubmitting] = useState(false);

    // Inspection State
    const [inspectionDate, setInspectionDate] = useState<Date>();
    const [checklist, setChecklist] = useState<Checklist>({ noIllegalMods: false });
    const [inspectorNotes, setInspectorNotes] = useState('');
    const [photos, setPhotos] = useState<File[]>([]);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [inspectorName, setInspectorName] = useState("");
    const [isEditingDetails, setIsEditingDetails] = useState(false);
    
    // Fee Calculation State
    const [isFeeDialogOpen, setIsFeeDialogOpen] = useState(false);
    const [feeSummary, setFeeSummary] = useState<FeeSummary | null>(null);
    const [selectedFees, setSelectedFees] = useState<Record<string, boolean>>({});
    const [feeQuantities, setFeeQuantities] = useState<Record<string, number>>({});
    const [totalFee, setTotalFee] = useState(0);
    const [feeView, setFeeView] = useState<'selection' | 'summary'>('selection');

    // Payment State
    const [orNumber, setOrNumber] = useState('');
    const [receiptPhoto, setReceiptPhoto] = useState<File | null>(null);
    const receiptFileRef = useRef<HTMLInputElement>(null);
    
    // Edit State
    const [editableReg, setEditableReg] = useState<Partial<Registration>>({});

    const allFeeItems = Object.values(feeCategories).flat();
    const selectedFeeItems = allFeeItems.filter(item => selectedFees[item.item]);
    const isChecklistComplete = registration?.type === 'Vessel'
        ? (checklist.vesselColor && checklist.gearRegulations && checklist.noIllegalMods)
        : (checklist.gearRegulations && checklist.noIllegalMods);
        
    const vesselChecklistItems = [
        { id: 'vesselColor', label: "Vessel follows standard color (white body, yellow waterline)" },
        { id: 'gearRegulations', label: "Gear/s follow/s standard regulations" },
        { id: 'noIllegalMods', label: "No illegal modifications found" }
    ] as const;

    const gearChecklistItems = [
        { id: 'gearRegulations', label: "Gear/s follow/s standard regulations" },
        { id: 'noIllegalMods', label: "No illegal modifications found" }
    ] as const;


    useEffect(() => {
        if (registration) {
            setEditableReg({
                ownerName: registration.ownerName,
                email: registration.email,
                contact: registration.contact,
                address: registration.address,
                vesselName: registration.vesselName,
                vesselType: registration.vesselType,
                horsePower: registration.horsePower,
                engineMake: registration.engineMake,
                engineSerialNumber: registration.engineSerialNumber,
                length: registration.length,
                breadth: registration.breadth,
                depth: registration.depth,
                placeBuilt: registration.placeBuilt,
                materialUsed: registration.materialUsed,
                homePort: registration.homePort,
                mfvrNo: registration.mfvrNo,
                ssensNo: registration.ssensNo,
                mgClearanceNo: registration.mgClearanceNo,
                gearType: registration.gearType,
                specifications: registration.specifications,
            });
        }
    }, [registration]);


    if (!registration) return null;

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

    const handleRegDetailChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const { name, value } = e.target;
        setEditableReg(prev => ({ ...prev, [name]: value }));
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
        const summary: FeeSummary = {
            items: selectedFeeItems.map(item => ({
                ...item,
                quantity: feeQuantities[item.item] || 1
            })),
            total: totalFee,
        };
        setFeeSummary(summary);
        setIsFeeDialogOpen(false); // Close the dialog
        toast({ title: "Fees Calculated", description: `Total fee is Php ${totalFee.toFixed(2)}.` });
    };

    const handleInspectionSubmit = async () => {
        if (!user || !userData) return;
        setIsSubmitting(true);
        const isCompliant = Object.values(checklist).every(Boolean);
        const newStatus: Registration['status'] = isCompliant ? 'Approved' : 'Rejected';

        try {
            await updateDoc(doc(db, "caravan", registration.id), { 
                status: newStatus,
                'history': [...registration.history, { action: `Inspection ${isCompliant ? 'Passed' : 'Failed'}`, date: new Date().toISOString(), actor: inspectorName || userData.displayName }],
            });
            await createAuditLog(user.uid, userData.displayName, isCompliant ? 'ADMIN_INSPECTION_COMPLETED' : 'ADMIN_INSPECTION_FLAGGED', registration.id, { notes: inspectorNotes });
            toast({ title: "Inspection Submitted", description: `Registration marked as ${newStatus}` });
            onUpdate();
        } catch (error) {
            toast({ variant: 'destructive', title: 'Error', description: "Could not submit inspection." });
        } finally {
            setIsSubmitting(false);
        }
    };
    
    const handlePaymentSubmit = async () => {
        if (!user || !userData || !orNumber || !receiptPhoto) return;
        setIsSubmitting(true);
        try {
            const compressedPhoto = await compressImage(receiptPhoto);
            const photoRef = ref(storage, `caravan_receipts/${registration.id}/${compressedPhoto.name}`);
            await uploadBytes(photoRef, compressedPhoto);
            const url = await getDownloadURL(photoRef);
            
            await updateDoc(doc(db, "caravan", registration.id), {
                status: 'Paid',
                paymentDetails: { orNumber, receiptUrl: url, date: new Date().toISOString() },
                'history': [...registration.history, { action: 'Payment Verified', date: new Date().toISOString(), actor: userData.displayName }],
            });
            await createAuditLog(user.uid, userData.displayName, 'MAO_PAYMENT_VERIFIED', registration.id, { orNumber });
            toast({ title: "Payment Verified", description: `Registration ${registration.id} marked as Paid.` });
            onUpdate();
        } catch (error) {
             toast({ variant: 'destructive', title: 'Error', description: "Could not verify payment." });
        } finally {
            setIsSubmitting(false);
        }
    };
    
    const handleIssueLicense = async () => {
        if (!user || !userData) return;
        setIsSubmitting(true);
        try {
            const licenseId = `LIC-${registration.id.replace(/-/g, '')}`;
            const newLicense: License = {
                id: licenseId,
                registrationId: registration.id,
                name: registration.ownerName,
                type: registration.type,
                issueDate: format(new Date(), "yyyy-MM-dd"),
                expiryDate: format(new Date(new Date().getFullYear(), 11, 31), "yyyy-MM-dd"),
                status: 'Active',
                ownerEmail: registration.email,
            };
            await setDoc(doc(db, "licenses", licenseId), newLicense);
             await updateDoc(doc(db, "caravan", registration.id), {
                status: 'Licensed',
                'history': [...registration.history, { action: 'License Issued', date: new Date().toISOString(), actor: userData.displayName }],
            });
            await createAuditLog(user.uid, userData.displayName, 'ADMIN_LICENSE_ISSUED', registration.id, { licenseId });
            toast({ title: "License Issued", description: `License ${licenseId} has been created.` });
            onUpdate();
        } catch (error) {
            toast({ variant: 'destructive', title: 'Error', description: "Could not issue license." });
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleEditSubmit = async () => {
        if (!user || !userData || !editableReg) return;
        setIsSubmitting(true);
        try {
            await updateDoc(doc(db, "caravan", registration.id), editableReg);
            await createAuditLog(user.uid, userData.displayName, 'ADMIN_REGISTRATION_DELETED', registration.id, { context: 'caravan', details: 'edited' });
            toast({ title: "Registration Updated" });
            onUpdate();
        } catch (error) {
            toast({ variant: 'destructive', title: 'Error', description: "Could not update registration." });
        } finally {
            setIsSubmitting(false);
        }
    };


    return (
        <>
            {/* Edit Dialog */}
            <Dialog>
                <DialogTrigger asChild>
                    <DropdownMenuItem onSelect={e => e.preventDefault()}>
                        <Edit className="mr-2 h-4 w-4" /> {t("Edit")}
                    </DropdownMenuItem>
                </DialogTrigger>
                <DialogContent className="max-w-2xl">
                    <DialogHeader><DialogTitle>Edit Registration {registration.id}</DialogTitle></DialogHeader>
                    <ScrollArea className="max-h-[70vh] p-4">
                        <div className="space-y-4">
                            <h3 className="font-semibold text-lg">Owner Details</h3>
                            <Input value={editableReg?.ownerName} onChange={e => setEditableReg(p => ({...p, ownerName: e.target.value}))} placeholder="Owner Name" />
                            <Input value={editableReg?.email} onChange={e => setEditableReg(p => ({...p, email: e.target.value}))} placeholder="Email" />
                            <Input value={editableReg?.contact} onChange={e => setEditableReg(p => ({...p, contact: e.target.value}))} placeholder="Contact" />
                            <Input value={editableReg?.address} onChange={e => setEditableReg(p => ({...p, address: e.target.value}))} placeholder="Address" />
                            <Separator/>
                            <h3 className="font-semibold text-lg">{registration.type === 'Vessel' ? "Vessel" : "Gear"} Details</h3>
                             {registration.type === 'Vessel' ? (
                                <div className="space-y-4">
                                    <Input value={editableReg?.vesselName} onChange={handleRegDetailChange} name="vesselName" placeholder="Vessel Name" />
                                    <Input value={editableReg?.vesselType} onChange={handleRegDetailChange} name="vesselType" placeholder="Vessel Type" />
                                    <div className="grid grid-cols-2 gap-4">
                                        <Input value={editableReg?.horsePower} onChange={handleRegDetailChange} name="horsePower" placeholder="Horse Power" />
                                        <Input value={editableReg?.engineMake} onChange={handleRegDetailChange} name="engineMake" placeholder="Engine Make" />
                                        <Input value={editableReg?.engineSerialNumber} onChange={handleRegDetailChange} name="engineSerialNumber" placeholder="Engine S/N" />
                                        <Input value={editableReg?.length} onChange={handleRegDetailChange} name="length" placeholder="Length" />
                                        <Input value={editableReg?.breadth} onChange={handleRegDetailChange} name="breadth" placeholder="Breadth" />
                                        <Input value={editableReg?.depth} onChange={handleRegDetailChange} name="depth" placeholder="Depth" />
                                        <Input value={editableReg?.placeBuilt} onChange={handleRegDetailChange} name="placeBuilt" placeholder="Place Built" />
                                        <Input value={editableReg?.materialUsed} onChange={handleRegDetailChange} name="materialUsed" placeholder="Material Used" />
                                        <Input value={editableReg?.homePort} onChange={handleRegDetailChange} name="homePort" placeholder="Home Port" />
                                        <Input value={editableReg?.mfvrNo} onChange={handleRegDetailChange} name="mfvrNo" placeholder="MFVR No." />
                                        <Input value={editableReg?.ssensNo} onChange={handleRegDetailChange} name="ssensNo" placeholder="SSENS No." />
                                        <Input value={editableReg?.mgClearanceNo} onChange={handleRegDetailChange} name="mgClearanceNo" placeholder="MG Clearance No." />
                                    </div>
                                </div>
                            ) : (
                                <div className="space-y-4">
                                    <Input value={editableReg?.gearType} onChange={handleRegDetailChange} name="gearType" placeholder="Gear Type" />
                                    <Textarea value={editableReg?.specifications} onChange={handleRegDetailChange} name="specifications" placeholder="Specifications" />
                                </div>
                            )}
                        </div>
                    </ScrollArea>
                    <DialogFooter>
                        <Button onClick={handleEditSubmit} disabled={isSubmitting}>Update</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Inspect Dialog */}
            <Dialog>
                <DialogTrigger asChild>
                    <DropdownMenuItem onSelect={e => e.preventDefault()} disabled={registration.status !== 'Pending'}>
                        <Check className="mr-2 h-4 w-4" /> {t("Inspect Gear/Vessel")}
                    </DropdownMenuItem>
                </DialogTrigger>
                <DialogContent className="max-w-2xl">
                    <DialogHeader><DialogTitle>Inspection for {registration.vesselName || registration.gearType}</DialogTitle></DialogHeader>
                    <ScrollArea className="max-h-[70vh] p-4">
                    <div className="space-y-4">
                        <Input placeholder="Inspector Name" value={inspectorName} onChange={e => setInspectorName(e.target.value)} />
                        <Popover>
                            <PopoverTrigger asChild>
                                <Button
                                variant={"outline"}
                                className={cn(
                                    "w-full justify-start text-left font-normal",
                                    !inspectionDate && "text-muted-foreground"
                                )}
                                >
                                <CalendarIcon className="mr-2 h-4 w-4" />
                                {inspectionDate ? format(inspectionDate, "PPP") : <span>Pick a date</span>}
                                </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-auto p-0">
                                <Calendar
                                mode="single"
                                selected={inspectionDate}
                                onSelect={setInspectionDate}
                                initialFocus
                                />
                            </PopoverContent>
                        </Popover>

                        <Collapsible open={isEditingDetails} onOpenChange={setIsEditingDetails}>
                            <CollapsibleTrigger asChild>
                                <Button variant="outline" className="w-full">
                                    <Edit className="mr-2 h-4 w-4"/> Edit Registration Details
                                </Button>
                            </CollapsibleTrigger>
                            <CollapsibleContent className="space-y-4 pt-4">
                                {registration.type === 'Vessel' ? (
                                    <div className="grid grid-cols-2 gap-4">
                                        <Input value={editableReg?.vesselName} onChange={handleRegDetailChange} name="vesselName" placeholder="Vessel Name" />
                                        <Input value={editableReg?.vesselType} onChange={handleRegDetailChange} name="vesselType" placeholder="Vessel Type" />
                                        <Input value={editableReg?.horsePower} onChange={handleRegDetailChange} name="horsePower" placeholder="Horse Power" />
                                        <Input value={editableReg?.engineMake} onChange={handleRegDetailChange} name="engineMake" placeholder="Engine Make" />
                                        <Input value={editableReg?.length} onChange={handleRegDetailChange} name="length" placeholder="Length" />
                                        <Input value={editableReg?.breadth} onChange={handleRegDetailChange} name="breadth" placeholder="Breadth" />
                                    </div>
                                ) : (
                                    <div className="space-y-4">
                                        <Input value={editableReg?.gearType} onChange={handleRegDetailChange} name="gearType" placeholder="Gear Type" />
                                        <Textarea value={editableReg?.specifications} onChange={handleRegDetailChange} name="specifications" placeholder="Specifications" />
                                    </div>
                                )}
                                <Button size="sm" className="w-full" onClick={handleEditSubmit}><Save className="mr-2 h-4 w-4"/>Save Details</Button>
                            </CollapsibleContent>
                        </Collapsible>
                        
                        <div className="space-y-2 pt-2">
                           <h4 className="font-medium text-sm mb-2">{t("Compliance Checklist")}</h4>
                            {(registration.type === 'Vessel' ? vesselChecklistItems : gearChecklistItems).map(item => (
                                <div key={item.id} className="flex items-center space-x-2">
                                    <Checkbox id={item.id} onCheckedChange={c => handleChecklistChange(item.id as keyof Checklist, !!c)} />
                                    <Label htmlFor={item.id} className="text-sm font-normal">{item.label}</Label>
                                </div>
                            ))}
                        </div>

                        <Textarea placeholder="Inspector notes..." value={inspectorNotes} onChange={e => setInspectorNotes(e.target.value)} />
                        
                        <div>
                            <input type="file" multiple ref={fileInputRef} className="hidden" onChange={handlePhotoUpload} />
                            <Button variant="outline" type="button" className="w-full" onClick={() => fileInputRef.current?.click()}>
                                <Upload className="mr-2 h-4 w-4" /> {t("Upload Photos")}
                            </Button>
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                            {photos.map((photo, index) => (
                                <div key={index} className="relative group">
                                    <Image src={URL.createObjectURL(photo)} alt={`preview ${index}`} width={100} height={100} className="w-full h-auto rounded-md object-cover"/>
                                    <Button variant="destructive" size="icon" className="absolute top-1 right-1 h-6 w-6 opacity-0 group-hover:opacity-100" onClick={() => removePhoto(index)}><X className="h-4 w-4" /></Button>
                                </div>
                            ))}
                        </div>

                        <Dialog open={isFeeDialogOpen} onOpenChange={setIsFeeDialogOpen}>
                            <DialogTrigger asChild>
                                <Button variant="secondary" className="w-full" disabled={!isChecklistComplete}>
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
                                                    "LICENSE FEE: Fisherfolks using nets": feeCategories.nets,
                                                    "LICENSE FEE: Fisherfolks Using Other Fishing Gears": feeCategories.otherGears,
                                                    "LICENSE FEE: Fisherfolk using traps/gears": feeCategories.traps,
                                                    "LICENSE FEE: Fisherfolks Using Hook and Line": feeCategories.hookAndLine,
                                                }).map(([category, items]) => {
                                                    const isVesselCategory = category === "VESSELS REGISTRATION FEE" || category === "CERTIFICATES";
                                                    const isGearCategory = category.startsWith("LICENSE FEE");
                                                    const isDisabled = (registration?.type === 'Gear' && isVesselCategory) || (registration?.type === 'Vessel' && isGearCategory);

                                                    return (
                                                    <div key={category} className={cn(isDisabled && "opacity-50 pointer-events-none")}>
                                                        <h4 className="font-bold mb-2">{category}</h4>
                                                        <div className="divide-y">
                                                            {items.map(item => (
                                                                <div key={item.item} className="grid grid-cols-[auto,1fr,auto] items-center gap-x-4 p-2">
                                                                    <Checkbox id={item.item} checked={selectedFees[item.item]} onCheckedChange={(checked) => handleFeeSelection(item.item, !!checked)} disabled={isDisabled} />
                                                                    <div className="flex flex-col"><Label htmlFor={item.item}>{item.item}</Label></div>
                                                                    <div className="flex items-center gap-2 justify-self-end">
                                                                        {item.hasQuantity && (<Input type="number" className="w-20 h-8" placeholder="Qty" value={feeQuantities[item.item] || ''} onChange={(e) => handleQuantityChange(item.item, e.target.value)} disabled={!selectedFees[item.item] || isDisabled}/>)}
                                                                        <div className="text-right w-24">Php {item.fee.toFixed(2)}</div>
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
                                            <div className="font-bold text-lg"><span>TOTAL: </span><span>Php {totalFee.toFixed(2)}</span></div>
                                            <Button onClick={() => setFeeView('summary')}>Proceed</Button>
                                        </div>
                                    </>
                                ) : (
                                    <div className="p-4">
                                        <h3 className="text-lg font-bold mb-4">Fee Summary</h3>
                                        <Table><TableHeader><TableRow><TableHead>Item</TableHead><TableHead className="text-right">Amount</TableHead></TableRow></TableHeader>
                                            <TableBody>
                                                {selectedFeeItems.map(item => (
                                                    <TableRow key={item.item}>
                                                        <TableCell>{item.item}{item.hasQuantity && feeQuantities[item.item] > 1 && (<span className="text-muted-foreground text-xs ml-2">(x{feeQuantities[item.item]} {item.unit})</span>)}</TableCell>
                                                        <TableCell className="text-right">Php {(item.hasQuantity ? item.fee * (feeQuantities[item.item] || 1) : item.fee).toFixed(2)}</TableCell>
                                                    </TableRow>
                                                ))}
                                            </TableBody>
                                        </Table>
                                        <Separator className="my-4"/><div className="flex justify-between items-center font-bold text-lg"><span>TOTAL:</span><span>Php {totalFee.toFixed(2)}</span></div>
                                        <div className="flex justify-end gap-2 mt-4">
                                            <Button variant="outline" onClick={() => setFeeView('selection')}><ArrowLeft className="mr-2 h-4 w-4"/> Back</Button>
                                            <Button onClick={handleSubmitFees}>Submit Fees</Button>
                                        </div>
                                    </div>
                                )}
                            </DialogContent>
                        </Dialog>
                        
                        {feeSummary && (
                            <div className="pt-4">
                                <h4 className="font-medium text-sm mb-2">Fee Summary</h4>
                                <Card>
                                    <CardContent className="p-4 space-y-2">
                                        {feeSummary.items.map(item => (
                                            <div key={item.item} className="flex justify-between text-sm">
                                                <span>{item.item}{item.hasQuantity && item.quantity > 1 && ` (x${item.quantity})`}</span>
                                                <span>Php {(item.fee * item.quantity).toFixed(2)}</span>
                                            </div>
                                        ))}
                                        <Separator />
                                        <div className="flex justify-between font-bold">
                                            <span>Total</span>
                                            <span>Php {feeSummary.total.toFixed(2)}</span>
                                        </div>
                                    </CardContent>
                                </Card>
                            </div>
                        )}
                    </div>
                    </ScrollArea>
                    <DialogFooter>
                        <Button onClick={handleInspectionSubmit} disabled={isSubmitting}>Submit Inspection</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
            
            {/* Payment Dialog */}
            <Dialog>
                <DialogTrigger asChild>
                     <DropdownMenuItem onSelect={e => e.preventDefault()} disabled={registration.status !== 'Approved'}>
                        <Wallet className="mr-2 h-4 w-4" /> {t("Verify Payment")}
                    </DropdownMenuItem>
                </DialogTrigger>
                <DialogContent>
                    <DialogHeader><DialogTitle>Verify Payment for {registration.id}</DialogTitle></DialogHeader>
                    <div className="space-y-4">
                        <Input placeholder="OR Number" value={orNumber} onChange={e => setOrNumber(e.target.value)} />
                        <Button variant="outline" onClick={() => receiptFileRef.current?.click()}><Upload className="mr-2 h-4 w-4" /> Upload Receipt</Button>
                        <input type="file" ref={receiptFileRef} className="hidden" onChange={e => setReceiptPhoto(e.target.files?.[0] || null)} />
                        {receiptPhoto && <Image src={URL.createObjectURL(receiptPhoto)} alt="receipt" width={100} height={100} />}
                    </div>
                    <DialogFooter>
                        <Button onClick={handlePaymentSubmit} disabled={isSubmitting}>Verify</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* License Dialog */}
             <AlertDialog>
                <AlertDialogTrigger asChild>
                    <DropdownMenuItem onSelect={e => e.preventDefault()} disabled={registration.status !== 'Paid'}>
                        <Award className="mr-2 h-4 w-4"/> {t("Issue License")}
                    </DropdownMenuItem>
                </AlertDialogTrigger>
                <AlertDialogContent>
                    <AlertDialogHeader><AlertDialogTitle>Issue License?</AlertDialogTitle></AlertDialogHeader>
                    <AlertDialogDescription>This will issue a license for "{registration.vesselName || registration.gearType}". This action is final.</AlertDialogDescription>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={handleIssueLicense} disabled={isSubmitting}>Issue License</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    )
}


export default function AdminCaravanPage() {
  const { t } = useTranslation();
  const { user, userData } = useAuth();
  const { toast } = useToast();
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [selectedRegistration, setSelectedRegistration] = useState<Registration | null>(null);
  
  const fetchRegistrations = () => {
    const q = query(collection(db, "caravan"), orderBy("registrationDate", "desc"));
    const unsubscribe = onSnapshot(q, (snapshot) => {
        const caravanData: Registration[] = [];
        snapshot.forEach(doc => {
            caravanData.push({ id: doc.id, ...doc.data() } as Registration);
        });
        setRegistrations(caravanData);
    });
    return unsubscribe;
  }

  useEffect(() => {
    const unsubscribe = fetchRegistrations();
    return () => unsubscribe();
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


  return (
    <div className="flex-1 space-y-4 p-4 md:p-8 pt-6">
        <div className="flex items-center justify-between">
            <div>
                <h2 className="text-3xl font-bold tracking-tight flex items-center gap-2">
                    <Ship className="h-8 w-8"/> Caravan Registrations
                </h2>
                <p className="text-muted-foreground">On-site registration and licensing workflow.</p>
            </div>
            <CreateCaravanRegistrationDialog onRegistrationCreated={fetchRegistrations} />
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
                                    <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                            <Button size="icon" variant="ghost">
                                                <MoreHorizontal className="h-4 w-4"/>
                                            </Button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent>
                                            <DropdownMenuLabel>Workflow</DropdownMenuLabel>
                                            <WorkflowDialogs registration={reg} onUpdate={fetchRegistrations} />
                                            <DropdownMenuSeparator />
                                            <AlertDialog>
                                                <AlertDialogTrigger asChild>
                                                    <DropdownMenuItem className="text-destructive" onSelect={(e) => e.preventDefault()}>
                                                        <Trash2 className="mr-2 h-4 w-4"/> Delete
                                                    </DropdownMenuItem>
                                                </AlertDialogTrigger>
                                                <AlertDialogContent>
                                                    <AlertDialogHeader>
                                                        <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                                                        <AlertDialogDescription>This will permanently delete the registration for "{reg.vesselName || reg.gearType}". This action cannot be undone.</AlertDialogDescription>
                                                    </AlertDialogHeader>
                                                    <AlertDialogFooter>
                                                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                                                        <AlertDialogAction onClick={() => handleDelete(reg.id)}>Delete</AlertDialogAction>
                                                    </AlertDialogFooter>
                                                </AlertDialogContent>
                                            </AlertDialog>
                                        </DropdownMenuContent>
                                    </DropdownMenu>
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
    </div>
  );
}
