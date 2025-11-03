
'use client';

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PlusCircle, MoreHorizontal, Edit, Trash2, Check, X, Wallet, Award, Ship, FileText, Upload } from "lucide-react";
import { useTranslation } from "@/contexts/language-context";
import { useState, useEffect, useMemo, useRef } from "react";
import { collection, onSnapshot, addDoc, doc, updateDoc, deleteDoc, query, orderBy, setDoc } from "firebase/firestore";
import { db, storage } from "@/lib/firebase";
import { Registration, AuditLogAction, Fisherfolk, Inspection, Payment, License } from "@/lib/types";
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

    // Inspection State
    const [checklist, setChecklist] = useState({ vesselColor: false, gearRegulations: false, noIllegalMods: false });
    const [inspectorNotes, setInspectorNotes] = useState('');
    const [isInspecting, setIsInspecting] = useState(false);

    // Payment State
    const [orNumber, setOrNumber] = useState('');
    const [receiptPhoto, setReceiptPhoto] = useState<File | null>(null);
    const [isPaying, setIsPaying] = useState(false);
    const receiptFileRef = useRef<HTMLInputElement>(null);

    // License State
    const [isLicensing, setIsLicensing] = useState(false);
    
    // Edit State
    const [isEditing, setIsEditing] = useState(false);
    const [editableReg, setEditableReg] = useState<Partial<Registration> | null>(null);

    useEffect(() => {
        if (registration) {
            setEditableReg({
                ownerName: registration.ownerName,
                email: registration.email,
                contact: registration.contact,
                address: registration.address,
                vesselName: registration.vesselName,
                gearType: registration.gearType,
            });
        }
    }, [registration]);


    if (!registration) return null;

    const handleChecklistChange = (key: keyof typeof checklist, value: boolean) => {
        setChecklist(prev => ({ ...prev, [key]: value }));
    };

    const handleInspectionSubmit = async () => {
        if (!user || !userData) return;
        setIsInspecting(true);
        const isCompliant = Object.values(checklist).every(Boolean);
        const newStatus: Registration['status'] = isCompliant ? 'Approved' : 'Rejected';

        try {
            await updateDoc(doc(db, "caravan", registration.id), { 
                status: newStatus,
                'history': [...registration.history, { action: `Inspection ${isCompliant ? 'Passed' : 'Failed'}`, date: new Date().toISOString(), actor: userData.displayName }],
            });
            await createAuditLog(user.uid, userData.displayName, isCompliant ? 'ADMIN_INSPECTION_COMPLETED' : 'ADMIN_INSPECTION_FLAGGED', registration.id, { notes: inspectorNotes });
            toast({ title: "Inspection Submitted", description: `Registration marked as ${newStatus}` });
            onUpdate();
        } catch (error) {
            toast({ variant: 'destructive', title: 'Error', description: "Could not submit inspection." });
        } finally {
            setIsInspecting(false);
        }
    };
    
    const handlePaymentSubmit = async () => {
        if (!user || !userData || !orNumber || !receiptPhoto) return;
        setIsPaying(true);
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
            setIsPaying(false);
        }
    };
    
    const handleIssueLicense = async () => {
        if (!user || !userData) return;
        setIsLicensing(true);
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
            setIsLicensing(false);
        }
    };

    const handleEditSubmit = async () => {
        if (!user || !userData || !editableReg) return;
        setIsEditing(true);
        try {
            await updateDoc(doc(db, "caravan", registration.id), editableReg);
            await createAuditLog(user.uid, userData.displayName, 'ADMIN_REGISTRATION_DELETED', registration.id, { context: 'caravan', details: 'edited' });
            toast({ title: "Registration Updated" });
            onUpdate();
        } catch (error) {
            toast({ variant: 'destructive', title: 'Error', description: "Could not update registration." });
        } finally {
            setIsEditing(false);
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
                <DialogContent>
                    <DialogHeader><DialogTitle>Edit Registration {registration.id}</DialogTitle></DialogHeader>
                    <div className="space-y-4">
                        <Input value={editableReg?.ownerName} onChange={e => setEditableReg(p => ({...p, ownerName: e.target.value}))} placeholder="Owner Name" />
                        <Input value={editableReg?.vesselName} onChange={e => setEditableReg(p => ({...p, vesselName: e.target.value}))} placeholder="Vessel/Gear Name" />
                    </div>
                    <DialogFooter>
                        <Button onClick={handleEditSubmit} disabled={isEditing}>Update</Button>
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
                <DialogContent>
                    <DialogHeader><DialogTitle>Inspection for {registration.vesselName}</DialogTitle></DialogHeader>
                    <div className="space-y-4">
                        <div className="flex items-center space-x-2"><Checkbox id="vesselColor" onCheckedChange={c => handleChecklistChange('vesselColor', !!c)} /><Label htmlFor="vesselColor">Complies with color code</Label></div>
                        <div className="flex items-center space-x-2"><Checkbox id="gearRegs" onCheckedChange={c => handleChecklistChange('gearRegulations', !!c)} /><Label htmlFor="gearRegs">Gear follows regulations</Label></div>
                        <div className="flex items-center space-x-2"><Checkbox id="noIllegal" onCheckedChange={c => handleChecklistChange('noIllegalMods', !!c)} /><Label htmlFor="noIllegal">No illegal modifications</Label></div>
                        <Textarea placeholder="Inspector notes..." value={inspectorNotes} onChange={e => setInspectorNotes(e.target.value)} />
                    </div>
                    <DialogFooter>
                        <Button onClick={handleInspectionSubmit} disabled={isInspecting}>Submit Inspection</Button>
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
                        <Button onClick={handlePaymentSubmit} disabled={isPaying}>Verify</Button>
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
                        <AlertDialogAction onClick={handleIssueLicense} disabled={isLicensing}>Issue License</AlertDialogAction>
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
