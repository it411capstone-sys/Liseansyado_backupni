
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

type WorkflowStep = 'register' | 'inspect' | 'pay' | 'license';

function getStepFromStatus(status: Registration['status']): WorkflowStep {
    switch(status) {
        case 'Pending': return 'inspect';
        case 'Approved': return 'pay';
        case 'Paid': return 'license';
        default: return 'inspect'; // Default to inspect if licensed or rejected
    }
}

function WorkflowDialog({ registration: initialRegistration, onOpenChange, open }: { registration: Registration | null, onOpenChange: (open: boolean) => void, open: boolean }) {
    const { t } = useTranslation();
    const { user, userData } = useAuth();
    const { toast } = useToast();

    // Shared State
    const [currentStep, setCurrentStep] = useState<WorkflowStep>('register');
    const [registration, setRegistration] = useState<Registration | null>(initialRegistration);
    const [isSubmitting, setIsSubmitting] = useState(false);
    
    // Registration State
    const [ownerInfo, setOwnerInfo] = useState<any | null>(null);
    const [regStep, setRegStep] = useState(1);

    // Inspection State
    const [inspectionDate, setInspectionDate] = useState<Date>();
    const [checklist, setChecklist] = useState<Checklist>({ noIllegalMods: false });
    const [inspectorNotes, setInspectorNotes] = useState('');
    const [photos, setPhotos] = useState<File[]>([]);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [inspectorName, setInspectorName] = useState("");
    const [feeSummary, setFeeSummary] = useState<FeeSummary | null>(null);
    
    // Payment State
    const [orNumber, setOrNumber] = useState('');
    const [receiptPhoto, setReceiptPhoto] = useState<File | null>(null);
    const receiptFileRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        setRegistration(initialRegistration);
        if (initialRegistration) {
            setCurrentStep(getStepFromStatus(initialRegistration.status));
        } else {
            setCurrentStep('register');
            setRegStep(1);
            setOwnerInfo(null);
        }
    }, [initialRegistration]);

    const handleNextRegStep = (values: any) => {
        setOwnerInfo(values);
        setRegStep(2);
    };

    const handleRegistrationComplete = (newRegistration: Registration) => {
        setRegistration(newRegistration);
        setCurrentStep('inspect');
    }

    const handleInspectionSubmit = async () => {
        if (!user || !userData || !registration) return;
        setIsSubmitting(true);
        const isCompliant = Object.values(checklist).every(Boolean);
        const newStatus: Registration['status'] = isCompliant ? 'Approved' : 'Rejected';

        try {
            await updateDoc(doc(db, "caravan", registration.id), { 
                status: newStatus,
                history: [...registration.history, { action: `Inspection ${isCompliant ? 'Passed' : 'Failed'}`, date: new Date().toISOString(), actor: inspectorName || userData.displayName }],
                inspectionDetails: {
                    date: inspectionDate ? format(inspectionDate, 'yyyy-MM-dd') : null,
                    inspector: inspectorName,
                    notes: inspectorNotes,
                    checklist,
                    feeSummary
                }
            });
            await createAuditLog(user.uid, userData.displayName, isCompliant ? 'ADMIN_INSPECTION_COMPLETED' : 'ADMIN_INSPECTION_FLAGGED', registration.id, { notes: inspectorNotes });
            toast({ title: "Inspection Submitted", description: `Registration marked as ${newStatus}` });
            setRegistration(prev => prev ? {...prev, status: newStatus} : null);
            setCurrentStep('pay');
        } catch (error) {
            toast({ variant: 'destructive', title: 'Error', description: "Could not submit inspection." });
        } finally {
            setIsSubmitting(false);
        }
    };
    
    const handlePaymentSubmit = async () => {
        if (!user || !userData || !registration) return;
        setIsSubmitting(true);
        try {
            let url: string | null = null;
            if (receiptPhoto) {
                const compressedPhoto = await compressImage(receiptPhoto);
                const photoRef = ref(storage, `caravan_receipts/${registration.id}/${compressedPhoto.name}`);
                await uploadBytes(photoRef, compressedPhoto);
                url = await getDownloadURL(photoRef);
            }
            
            await updateDoc(doc(db, "caravan", registration.id), {
                status: 'Paid',
                paymentDetails: { orNumber, receiptUrl: url, date: new Date().toISOString() },
                history: [...registration.history, { action: 'Payment Verified', date: new Date().toISOString(), actor: userData.displayName }],
            });
            await createAuditLog(user.uid, userData.displayName, 'MAO_PAYMENT_VERIFIED', registration.id, { orNumber });
            toast({ title: "Payment Verified", description: `Registration ${registration.id} marked as Paid.` });
            setRegistration(prev => prev ? {...prev, status: 'Paid'} : null);
            setCurrentStep('license');
        } catch (error) {
             toast({ variant: 'destructive', title: 'Error', description: "Could not verify payment." });
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleIssueLicense = async () => {
        if (!user || !userData || !registration) return;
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
                history: [...registration.history, { action: 'License Issued', date: new Date().toISOString(), actor: userData.displayName }],
            });
            await createAuditLog(user.uid, userData.displayName, 'ADMIN_LICENSE_ISSUED', registration.id, { licenseId });
            toast({ title: "License Issued", description: `License ${licenseId} has been created.` });
            onOpenChange(false); // Close dialog on completion
        } catch (error) {
            toast({ variant: 'destructive', title: 'Error', description: "Could not issue license." });
        } finally {
            setIsSubmitting(false);
        }
    };
    
    // This is a minimal version of the Inspection UI needed for the thought process. The full implementation will be more detailed.
    const renderInspectionStep = () => (
        <div className="space-y-4">
            <h3 className="font-semibold text-lg">Inspection for {registration?.vesselName || registration?.gearType}</h3>
            {/* ... Full inspection form will be rendered here ... */}
            <p>Inspection form goes here...</p>
            <Button onClick={handleInspectionSubmit} disabled={isSubmitting}>Proceed to Payment</Button>
        </div>
    );
     const renderPaymentStep = () => (
        <div className="space-y-4">
            <h3 className="font-semibold text-lg">Payment Verification</h3>
            <p>Payment form goes here...</p>
            <Button onClick={handlePaymentSubmit} disabled={isSubmitting}>Proceed to License</Button>
        </div>
    );
    const renderLicenseStep = () => (
        <div className="space-y-4 text-center">
            <h3 className="font-semibold text-lg">Issue License</h3>
            <p>Ready to issue the final license for this registration.</p>
            <Button onClick={handleIssueLicense} disabled={isSubmitting}>Issue License and Finish</Button>
        </div>
    );

    const renderContent = () => {
        switch (currentStep) {
            case 'inspect': return renderInspectionStep();
            case 'pay': return renderPaymentStep();
            case 'license': return renderLicenseStep();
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
  const [selectedRegistration, setSelectedRegistration] = useState<Registration | null>(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  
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

  const handleOpenNewDialog = () => {
    setSelectedRegistration(null);
    setIsDialogOpen(true);
  }

  const handleOpenExistingDialog = (reg: Registration) => {
    setSelectedRegistration(reg);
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
                            <TableRow key={reg.id} className="cursor-pointer" onClick={() => handleOpenExistingDialog(reg)}>
                                <TableCell className="font-medium">{reg.ownerName}</TableCell>
                                <TableCell>{reg.vesselName !== 'N/A' ? reg.vesselName : reg.gearType}</TableCell>
                                <TableCell>{reg.type}</TableCell>
                                <TableCell>
                                     <Badge variant={getStatusBadgeVariant(reg.status)} className={cn(reg.status === 'Licensed' && 'bg-green-600 text-white')}>
                                        {t(reg.status)}
                                    </Badge>
                                </TableCell>
                                <TableCell className="text-right">
                                    <Button size="sm" variant="outline">
                                        Resume
                                    </Button>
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

      <WorkflowDialog 
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        registration={selectedRegistration}
      />
    </div>
  );
}
