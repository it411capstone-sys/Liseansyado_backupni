
'use client';

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PlusCircle, MoreHorizontal, Edit, Trash2, Loader2, Ship, FileText, Check, X, Wallet, Award } from "lucide-react";
import { useTranslation } from "@/contexts/language-context";
import { useState, useEffect, useMemo } from "react";
import { collection, onSnapshot, addDoc, doc, updateDoc, deleteDoc, query, orderBy, setDoc } from "firebase/firestore";
import { db, auth } from "@/lib/firebase";
import { Registration, AuditLogAction, Fisherfolk } from "@/lib/types";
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
import Link from "next/link";
import { RegistrationForm } from "@/components/fisherfolk/registration-form";
import FisherfolkRegisterDetailsPage from "@/app/fisherfolk/register/details/page";
import { z } from "zod";
import { ScrollArea } from "@/components/ui/scroll-area";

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


export default function AdminCaravanPage() {
  const { t } = useTranslation();
  const { user, userData } = useAuth();
  const { toast } = useToast();
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [selectedRegistration, setSelectedRegistration] = useState<Registration | null>(null);

  useEffect(() => {
    const q = query(collection(db, "caravan"), orderBy("registrationDate", "desc"));
    const unsubscribe = onSnapshot(q, (snapshot) => {
        const caravanData: Registration[] = [];
        snapshot.forEach(doc => {
            caravanData.push({ id: doc.id, ...doc.data() } as Registration);
        });
        setRegistrations(caravanData);
    });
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

  const handleUpdateStatus = async (registrationId: string, newStatus: Registration['status']) => {
      if (!user || !userData) return;
      try {
          await updateDoc(doc(db, "caravan", registrationId), { status: newStatus });
          await createAuditLog(user.uid, userData.displayName, 'ADMIN_REGISTRATION_APPROVED', registrationId, { context: 'caravan', newStatus });
          toast({ title: "Status Updated", description: `Registration has been marked as ${newStatus}` });
      } catch (error) {
          toast({ variant: 'destructive', title: 'Error updating status' });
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
            <CreateCaravanRegistrationDialog onRegistrationCreated={() => {}} />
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
                                <TableCell>{reg.status}</TableCell>
                                <TableCell className="text-right">
                                    <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                            <Button size="icon" variant="ghost">
                                                <MoreHorizontal className="h-4 w-4"/>
                                            </Button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent>
                                            <DropdownMenuLabel>Workflow</DropdownMenuLabel>
                                            <DropdownMenuItem onSelect={() => handleUpdateStatus(reg.id, 'Approved')}>
                                                <Check className="mr-2 h-4 w-4"/> Mark as Inspected
                                            </DropdownMenuItem>
                                            <DropdownMenuItem onSelect={() => handleUpdateStatus(reg.id, 'Paid')}>
                                                <Wallet className="mr-2 h-4 w-4"/> Mark as Paid
                                            </DropdownMenuItem>
                                            <DropdownMenuItem onSelect={() => handleUpdateStatus(reg.id, 'Licensed')}>
                                                <Award className="mr-2 h-4 w-4"/> Mark as Licensed
                                            </DropdownMenuItem>
                                            <DropdownMenuSeparator />
                                            <DropdownMenuItem disabled>
                                                <Edit className="mr-2 h-4 w-4" /> Edit
                                            </DropdownMenuItem>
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
