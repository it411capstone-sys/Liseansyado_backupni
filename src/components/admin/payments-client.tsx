

'use client';

import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuCheckboxItem, DropdownMenuLabel } from "@/components/ui/dropdown-menu";
import { Search, MoreHorizontal, LinkIcon, Receipt, Hash, Bell, ListFilter, Check, FileLock, FilePen, XCircle, ArrowUpDown } from "lucide-react";
import { useState, useEffect, useMemo, useCallback } from "react";
import { useTranslation } from "@/contexts/language-context";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Separator } from "@/components/ui/separator";
import Link from "next/link";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Textarea } from "@/components/ui/textarea";
import { Payment, Fisherfolk, Registration, License, Inspection, AuditLogAction } from "@/lib/types";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { collection, onSnapshot, doc, updateDoc, addDoc, setDoc, getDoc, query, orderBy } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { format } from "date-fns";
import { ScrollArea } from "../ui/scroll-area";
import { useAuth } from "@/hooks/use-auth";
import { useIsMobile } from "@/hooks/use-mobile";

const createAuditLog = async (userId: string, userName: string, action: AuditLogAction, targetId: string) => {
    try {
        await addDoc(collection(db, "auditLogs"), {
            timestamp: new Date(),
            userId: userId,
            userName: userName,
            action: action,
            target: {
                type: 'payment',
                id: targetId,
            },
            details: {}
        });
    } catch (error) {
        console.error("Error writing audit log: ", error);
    }
};

const DetailsPanel = ({
    payment,
    role,
    fisherfolk,
    inspections,
    orNumber,
    isCertified,
    onOrNumberChange,
    onIsCertifiedChange,
    onMtoSubmit,
    onMaoVerify,
    onRejectPayment,
    onEditPayment
}: {
    payment: Payment | null;
    role: 'admin' | 'mto';
    fisherfolk: Record<string, Fisherfolk>;
    inspections: Inspection[];
    orNumber: string;
    isCertified: boolean;
    onOrNumberChange: (value: string) => void;
    onIsCertifiedChange: (value: boolean) => void;
    onMtoSubmit: (paymentId: string) => void;
    onMaoVerify: (paymentId: string) => void;
    onRejectPayment: (paymentId: string) => void;
    onEditPayment: (payment: Payment) => void;
}) => {
    const { t } = useTranslation();

    const getPayerAvatar = (payerId: string) => {
        return fisherfolk[payerId]?.avatarUrl || `https://i.pravatar.cc/150?u=${payerId}`;
    };

    if (!payment) {
        return (
            <Card className="h-full flex items-center justify-center">
                <CardContent className="text-center p-6">
                    <Receipt className="mx-auto h-12 w-12 text-muted-foreground" />
                    <h3 className="mt-4 text-lg font-medium">{t("No Payment Selected")}</h3>
                    <p className="mt-1 text-sm text-muted-foreground">{t("Click on a transaction from the list to view its details here.")}</p>
                </CardContent>
            </Card>
        );
    }
    const currentInspection = inspections.find(i => i.registrationId === payment.registrationId);

    return (
        <Card>
            <CardHeader>
                <div className="flex justify-between items-start">
                    <div>
                        <CardTitle className="text-sm font-mono">{payment.transactionId}</CardTitle>
                        <CardDescription>{payment.date}</CardDescription>
                    </div>
                </div>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
                {currentInspection?.feeSummary && (
                    <div>
                        <h4 className="font-medium mb-2 text-foreground">Fee Details</h4>
                        <div className="p-4 border rounded-lg space-y-2 bg-muted/30">
                            {currentInspection.feeSummary.items.map(item => (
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
                            <Separator className="my-2" />
                            <div className="flex justify-between items-center font-bold">
                                <span>TOTAL</span>
                                <span>Php {currentInspection.feeSummary.total.toFixed(2)}</span>
                            </div>
                        </div>
                    </div>
                )}
                <Separator />
                <div className="flex justify-between items-center">
                    <span className="text-muted-foreground">{t("Amount")}</span>
                    <span className="font-bold text-lg">₱{payment.amount.toFixed(2)}</span>
                </div>
                <Separator />

                <div>
                    <h4 className="font-medium mb-2">{t("Payer Information")}</h4>
                    <div className="flex items-center gap-2 p-2 rounded-md bg-muted">
                        <Avatar className="h-10 w-10">
                            <AvatarImage src={getPayerAvatar(payment.payerId)} />
                            <AvatarFallback>{payment.payerName.charAt(0)}</AvatarFallback>
                        </Avatar>
                        <div>
                            <p className="font-semibold">{payment.payerName}</p>
                        </div>
                    </div>
                </div>

                <div>
                    <h4 className="font-medium mb-2">{t("Registration Details")}</h4>
                    {role === 'mto' ? (
                        <Button variant="outline" className="w-full justify-start" disabled>
                            <FileLock className="mr-2 h-4 w-4" />
                            {payment.registrationId}
                        </Button>
                    ) : (
                        <Link href={`/admin/registrations?id=${payment.registrationId}`} className="w-full">
                            <Button variant="outline" className="w-full justify-start">
                                <LinkIcon className="mr-2 h-4 w-4" />
                                {payment.registrationId}
                            </Button>
                        </Link>
                    )}
                </div>

                {payment.uploadedReceiptUrl && role === 'admin' && (
                    <Dialog>
                        <DialogTrigger asChild>
                            <div>
                                <h4 className="font-medium mb-2">{t("Uploaded Receipt")}</h4>
                                <img src={payment.uploadedReceiptUrl} alt="Receipt" className="rounded-md border cursor-pointer hover:opacity-80" />
                            </div>
                        </DialogTrigger>
                        <DialogContent>
                            <DialogHeader>
                                <DialogTitle>{t("Uploaded Receipt")}</DialogTitle>
                                <DialogDescription>Transaction ID: {payment.transactionId}</DialogDescription>
                            </DialogHeader>
                            <img src={payment.uploadedReceiptUrl} alt="Receipt" className="rounded-md w-full h-auto" />
                        </DialogContent>
                    </Dialog>
                )}

                {role === 'admin' && payment.uploadedOrNumber && (
                    <div>
                        <Label htmlFor="or-number-fisherfolk">{t("OR Number (from Fisherfolk)")}</Label>
                        <div className="flex items-center gap-2 p-2 rounded-md bg-muted font-mono text-xs min-h-10">
                            <Hash className="h-4 w-4" />
                            {payment.uploadedOrNumber}
                        </div>
                    </div>
                )}

                <div>
                    <Label htmlFor="or-number">{t("OR Number")}</Label>
                    {role === 'mto' && payment.status !== 'For Verification' && payment.status !== 'Paid' ? (
                        <div className="space-y-4">
                            <Input
                                id="or-number"
                                placeholder="Enter Official Receipt No."
                                value={orNumber}
                                onChange={(e) => onOrNumberChange(e.target.value)}
                                disabled={payment.status === 'For Verification' || payment.status === 'Paid'}
                            />
                            <div className="p-4 border rounded-md space-y-4">
                                <div className="flex items-start space-x-3">
                                    <Checkbox id="certification" checked={isCertified} onCheckedChange={(checked) => onIsCertifiedChange(!!checked)} className="mt-1" disabled={payment.status === 'For Verification' || payment.status === 'Paid'} />
                                    <div className="grid gap-1.5 leading-none">
                                        <label
                                            htmlFor="certification"
                                            className="text-xs italic text-muted-foreground"
                                        >
                                            "I hereby CERTIFY that the mentioned applicant for Fishing permits / licenses paid the corresponding fees under Municipal Ordinance 6-2010 and Municipal Revenue Code."
                                        </label>
                                    </div>
                                </div>
                                <div className="text-center">
                                    <p className="font-semibold">MS. MARY JANE C. CANTUTAY</p>
                                    <p className="text-xs text-muted-foreground">Municipal Treasurer</p>
                                </div>
                            </div>

                            <Button className="w-full" onClick={() => onMtoSubmit(payment.id)} disabled={payment.status === 'For Verification' || payment.status === 'Paid'}>Submit to MAO</Button>
                        </div>
                    ) : (
                        <div className="flex items-center gap-2 p-2 rounded-md bg-muted font-mono text-xs min-h-10">
                            <Hash className="h-4 w-4" />
                            {(payment.referenceNumber && payment.referenceNumber !== 'N/A') ? payment.referenceNumber : (orNumber || 'Not provided')}
                        </div>
                    )}
                </div>

                {role === 'admin' && payment.mtoVerifiedStatus === 'verified' && payment.status === 'For Verification' && (
                    <AlertDialog>
                        <Separator />
                        <div className="space-y-2 text-center">
                            <div className="space-y-2">
                                <Button
                                    variant="default"
                                    className="w-full"
                                    disabled={!payment.uploadedOrNumber || !payment.uploadedReceiptUrl}
                                    onClick={() => onMaoVerify(payment.id)}
                                    title={!payment.uploadedOrNumber || !payment.uploadedReceiptUrl ? "Fisherfolk has not submitted their receipt yet." : "Verify Payment"}
                                >
                                    <Check className="mr-2 h-4 w-4" /> {t("Verify Payment")}
                                </Button>
                                <AlertDialogTrigger asChild>
                                    <Button variant="destructive" className="w-full" onClick={(e) => { e.stopPropagation(); }}>
                                        <XCircle className="mr-2 h-4 w-4" /> Reject Payment
                                    </Button>
                                </AlertDialogTrigger>
                            </div>
                        </div>
                        <AlertDialogContent>
                            <AlertDialogHeader>
                                <AlertDialogTitle>Reject Payment Confirmation</AlertDialogTitle>
                                <AlertDialogDescription>
                                    Are you sure you want to reject this payment? This action cannot be undone.
                                </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                <AlertDialogAction onClick={() => onRejectPayment(payment.id)}>
                                    Reject
                                </AlertDialogAction>
                            </AlertDialogFooter>
                        </AlertDialogContent>
                    </AlertDialog>
                )}
            </CardContent>
        </Card>
    );
}

export function PaymentsClient({ role }: { role: 'admin' | 'mto' }) {
    const { toast } = useToast();
    const { user, userData } = useAuth();
    const [localPayments, setLocalPayments] = useState<Payment[]>([]);
    const [fisherfolk, setFisherfolk] = useState<Record<string, Fisherfolk>>({});
    const [registrations, setRegistrations] = useState<Registration[]>([]);
    const [inspections, setInspections] = useState<Inspection[]>([]);
    const [selectedPayment, setSelectedPayment] = useState<Payment | null>(null);
    const [searchTerm, setSearchTerm] = useState('');
    const { t } = useTranslation();
    const [statusFilters, setStatusFilters] = useState<string[]>([]);
    const [orNumber, setOrNumber] = useState("");
    const [isCertified, setIsCertified] = useState(false);
    const [sortOption, setSortOption] = useState<string>("date-desc");
    const isMobile = useIsMobile();
    
    useEffect(() => {
        const paymentsQuery = query(collection(db, "payments"), orderBy("date", "desc"));
        const unsubPayments = onSnapshot(paymentsQuery, (snapshot) => {
            const paymentsData: Payment[] = [];
            snapshot.forEach(doc => paymentsData.push({ id: doc.id, ...doc.data() } as Payment));
            setLocalPayments(paymentsData);
        });
        const unsubFisherfolk = onSnapshot(collection(db, "fisherfolk"), (snapshot) => {
            const fisherfolkData: Record<string, Fisherfolk> = {};
            snapshot.forEach(doc => fisherfolkData[doc.id] = { uid: doc.id, ...doc.data() } as Fisherfolk);
            setFisherfolk(fisherfolkData);
        });
         const unsubRegistrations = onSnapshot(collection(db, "registrations"), (snapshot) => {
            const regsData: Registration[] = [];
            snapshot.forEach(doc => regsData.push({ id: doc.id, ...doc.data() } as Registration));
            setRegistrations(regsData);
        });
        const unsubInspections = onSnapshot(collection(db, "inspections"), (snapshot) => {
            const insps: Inspection[] = [];
            snapshot.forEach((doc) => {
                const data = doc.data();
                if (data.scheduledDate) {
                    insps.push({ id: doc.id, ...data, scheduledDate: data.scheduledDate.toDate() } as Inspection);
                }
            });
            setInspections(insps);
        });

        return () => {
            unsubPayments();
            unsubFisherfolk();
            unsubRegistrations();
            unsubInspections();
        };
    }, []);

    const updatePaymentInDb = async (paymentId: string, updates: Partial<Payment>) => {
        const paymentRef = doc(db, "payments", paymentId);
        try {
            await updateDoc(paymentRef, updates as any);
        } catch (error) {
            console.error("Error updating payment: ", error);
            toast({
                variant: "destructive",
                title: "Update Failed",
                description: `Could not update payment ${paymentId}.`,
            });
        }
    };


    const handleSendNotification = async (payment: Payment) => {
        if (!payment) return;
        const payer = Object.values(fisherfolk).find(f => f.displayName === payment.payerName);
        if (payer) {
            const salutation = `Dear ${payment.payerName},\n\n`;
            const signature = `\n\nThank you,\nLiSEAnsyado Admin`;
            let bodyMessage = "";
            let notifTitle = "Payment Update";

            if (payment.status === 'Paid') {
                bodyMessage = `This is to confirm your recent payment has been successfully verified. Your e-license will be available in your portal shortly, and your physical license can be claimed at the Municipal Agriculture Office.\n\nTransaction ID: ${payment.transactionId}\nOR Number: ${payment.referenceNumber}\nAmount: ₱${payment.amount.toFixed(2)}`;
                notifTitle = "Payment Confirmed";
            } else if (payment.status === 'Failed') {
                bodyMessage = `Your payment verification has been rejected. Please review your submission and re-upload your receipt in the payments page.\n\n` +
                `Possible reasons for rejection:\n` +
                `    - Incorrect Payment Amount\n` +
                `    - Invalid OR Number\n` +
                `    - Unclear or unverified proof of payment\n\n` +
                `If you need assistance, contact the Municipal Treasurer’s Office.`;
                notifTitle = "Payment Rejected";
            } else {
                return;
            }
        
            const notificationMessage = `${salutation}${bodyMessage}${signature}`;
            
            try {
                await addDoc(collection(db, "notifications"), {
                    userId: payer.email,
                    date: new Date().toISOString(),
                    title: notifTitle,
                    message: notificationMessage,
                    isRead: false,
                    type: payment.status === 'Paid' ? 'Success' : 'Alert',
                    category: 'Payment'
                });
                toast({
                    title: t("Notification Sent"),
                    description: t("Payment update sent to {payerName}.").replace('{payerName}', payment.payerName),
                });
            } catch (error) {
                toast({ variant: "destructive", title: "Error", description: "Failed to send notification." });
            }
        }
    }
    
    const filteredPayments = useMemo(() => {
        let filtered = localPayments.filter(p => {
            const matchesSearch = (p.payerName && p.payerName.toLowerCase().includes(searchTerm.toLowerCase())) || 
                                  (p.registrationId && p.registrationId.toLowerCase().includes(searchTerm.toLowerCase()));
            const matchesStatus = statusFilters.length === 0 || statusFilters.includes(p.status);
            return matchesSearch && matchesStatus;
        });

        return filtered.sort((a, b) => {
            switch (sortOption) {
                case 'date-desc':
                    return new Date(b.date).getTime() - new Date(a.date).getTime();
                case 'date-asc':
                    return new Date(a.date).getTime() - new Date(b.date).getTime();
                case 'amount-desc':
                    return b.amount - a.amount;
                case 'amount-asc':
                    return a.amount - b.amount;
                default:
                    return new Date(b.date).getTime() - new Date(a.date).getTime();
            }
        });
    }, [localPayments, searchTerm, statusFilters, sortOption]);

    useEffect(() => {
        if (!isMobile && !selectedPayment && filteredPayments.length > 0) {
            setSelectedPayment(filteredPayments[0]);
        }
    }, [filteredPayments, selectedPayment, isMobile]);

    const handleStatusFilterChange = (status: string) => {
        setStatusFilters((prev) =>
          prev.includes(status)
            ? prev.filter((s) => s !== status)
            : [...prev, status]
        );
    };

    const getStatusBadgeVariant = (status: Payment['status']) => {
        switch (status) {
          case 'Paid':
            return 'default';
          case 'Pending':
            return 'secondary';
          case 'Failed':
            return 'destructive';
          case 'For Verification':
              return 'outline';
          default:
            return 'outline';
        }
    };

    const handleMtoSubmit = useCallback(async (paymentId: string) => {
        if (!paymentId || !selectedPayment || !user || !userData) return;
        if (!orNumber) {
            toast({
                variant: "destructive",
                title: "OR Number Required",
                description: "Please enter the Official Receipt number.",
            });
            return;
        }
        if (!isCertified) {
            toast({
                variant: "destructive",
                title: "Certification Required",
                description: "Please certify the payment by checking the box.",
            });
            return;
        }
        await updatePaymentInDb(paymentId, { 
            status: 'For Verification', 
            referenceNumber: orNumber, 
            mtoVerifiedStatus: 'verified' 
        });
        await createAuditLog(user.uid, userData.displayName, 'MTO_PAYMENT_CERTIFIED', paymentId);
        toast({
            title: "OR Number Submitted",
            description: `OR Number for payment ${paymentId} has been sent to MAO for verification.`,
        });

        // Send notification to fisherfolk
        const payer = fisherfolk[selectedPayment.payerId];
        if (payer) {
            const message = `Dear ${selectedPayment.payerName},\n\nGreat news! Your payment for registration ${selectedPayment.registrationId} is currently processing.\n\nTo finalize your transaction and verify the payment, you need to upload your receipt on your dedicated payment page.\n\nWhat you need to do now:\n\n1. Login to your LiSEAnsyado account and go to your payments page.\n2. Upload a clear photo or scan of your payment receipt and input the OR Number.\n\nThank you,\nLiSEAnsyado Admin`;
            
            await addDoc(collection(db, "notifications"), {
                userId: payer.email,
                date: new Date().toISOString(),
                title: "Action Required: Upload Your Payment Receipt",
                message: message,
                isRead: false,
                type: 'Alert',
                category: 'Payment'
            });
        }
    }, [orNumber, isCertified, user, userData, selectedPayment, fisherfolk, toast]);

    const handleMaoVerify = useCallback(async (paymentId: string) => {
        if (!paymentId || !user || !userData) return;
        const paymentToVerify = localPayments.find(p => p.id === paymentId);
        if (!paymentToVerify) return;

        try {
            await updatePaymentInDb(paymentId, {
                status: 'Paid',
                date: new Date().toISOString().split('T')[0],
            });
            
            await createAuditLog(user.uid, userData.displayName, 'MAO_PAYMENT_VERIFIED', paymentId);

            // Create admin notification
            await addDoc(collection(db, "adminNotifications"), {
                date: new Date().toISOString(),
                title: "Payment Verified",
                message: `Payment for ${paymentToVerify.registrationId} by ${paymentToVerify.payerName} has been verified.`,
                category: 'Payment',
                isRead: false,
                link: `/admin/payments`
            });
    
            toast({
                title: "Payment Verified",
                description: `Transaction ${paymentId} marked as Paid.`,
            });
            
            await handleSendNotification({ ...paymentToVerify, status: 'Paid' });

        } catch (error) {
            console.error("Error verifying payment:", error);
            toast({ variant: "destructive", title: "Error", description: "Failed to verify payment." });
        }
    }, [user, userData, localPayments, toast]);

    const handleRejectPayment = useCallback(async (paymentId: string) => {
        if (!paymentId || !user || !userData) return;
        const paymentToReject = localPayments.find(p => p.id === paymentId);
        if (!paymentToReject) return;

        await updatePaymentInDb(paymentId, { status: 'Failed' });
        await createAuditLog(user.uid, userData.displayName, 'ADMIN_PAYMENT_REJECTED', paymentId);
        toast({
            variant: "destructive",
            title: "Payment Rejected",
            description: `Transaction ${paymentId} has been marked as Failed.`,
        });
        
        await handleSendNotification({ ...paymentToReject, status: 'Failed' });
    }, [user, userData, localPayments, toast]);

    const handleSelectPayment = useCallback((payment: Payment) => {
        setSelectedPayment(payment);
        if(user && userData) {
            createAuditLog(user.uid, userData.displayName, 'ADMIN_PAYMENT_VIEWED', payment.id);
        }
        let initialOrNumber = payment.referenceNumber || payment.uploadedOrNumber || '';
        if (initialOrNumber === 'N/A') {
            initialOrNumber = '';
        }
        setOrNumber(initialOrNumber);
        setIsCertified(payment.mtoVerifiedStatus === 'verified');
    }, [user, userData]);
    
    const handleEditPayment = useCallback((payment: Payment) => {
        if (!payment.id) return;
        updatePaymentInDb(payment.id, { status: 'Pending', mtoVerifiedStatus: 'unverified' });
        toast({
            title: "Payment Now Editable",
            description: `You can now edit the OR Number for payment ${payment.id}.`,
        });
    }, [toast]);
    
    useEffect(() => {
        if (selectedPayment) {
            const updatedSelection = localPayments.find(p => p.id === selectedPayment.id);
            setSelectedPayment(updatedSelection || null);
        }
    }, [localPayments, selectedPayment?.id]);
    

  return (
    <div className="flex-1 space-y-4 p-4 md:p-8 pt-6">
      <Dialog>
          <div className="grid md:grid-cols-5 gap-8">
            <div className="md:col-span-3">
              <Card>
                <CardHeader>
                  <CardTitle>{t("Payment Management")}</CardTitle>
                  <CardDescription>{t("View and manage all payment transactions.")}</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="flex flex-col sm:flex-row items-center gap-2 pb-4">
                    <div className="relative flex-1 w-full">
                      <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                      <Input
                        placeholder={t("Search by payer or registration ID...")}
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="pl-8"
                      />
                    </div>
                    <div className="flex gap-2 w-full sm:w-auto">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="outline" className="gap-1 flex-1">
                            <ListFilter className="h-3.5 w-3.5" />
                            <span>{t("Status")}</span>
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          {(['Paid', 'Pending', 'Failed', 'For Verification'] as const).map(status => (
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
                          <Button variant="outline" className="gap-1 flex-1">
                            <ArrowUpDown className="h-3.5 w-3.5" />
                            <span>{t("Arrange by")}</span>
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onSelect={() => setSortOption('date-desc')}>{t("Date: Newest")}</DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => setSortOption('date-asc')}>{t("Date: Oldest")}</DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => setSortOption('amount-desc')}>{t("Amount: High to Low")}</DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => setSortOption('amount-asc')}>{t("Amount: Low to High")}</DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>
                  <div className="rounded-md border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>{t("Payer Name")}</TableHead>
                          <TableHead>{t("Amount")}</TableHead>
                          <TableHead>{t("Status")}</TableHead>
                          <TableHead>{t("Actions")}</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {filteredPayments.map(payment => {
                           const rowContent = (
                            <TableRow key={payment.id} onClick={() => handleSelectPayment(payment)} className="cursor-pointer" data-state={selectedPayment?.id === payment.id ? 'selected' : ''}>
                                <TableCell className="font-medium">{payment.payerName}</TableCell>
                                <TableCell>₱{payment.amount.toFixed(2)}</TableCell>
                                <TableCell>
                                  <Badge variant={getStatusBadgeVariant(payment.status)} className="capitalize">
                                    {t(payment.status)}
                                  </Badge>
                                </TableCell>
                                <TableCell>
                                  {role === 'mto' && (
                                    <Button variant="outline" size="sm" onClick={(e) => {
                                      e.stopPropagation();
                                      handleEditPayment(payment);
                                    }}>
                                      <FilePen className="mr-2 h-4 w-4" /> {t("Edit Payment")}
                                    </Button>
                                  )}
                                  {role === 'admin' && (payment.status === 'Paid' || payment.status === 'Failed') && (
                                    <DropdownMenu>
                                      <DropdownMenuTrigger asChild>
                                        <Button variant="ghost" size="icon" className="h-8 w-8">
                                          <MoreHorizontal className="h-4 w-4" />
                                        </Button>
                                      </DropdownMenuTrigger>
                                      <DropdownMenuContent align="end">
                                        <DropdownMenuLabel>{t("Actions")}</DropdownMenuLabel>
                                        <Dialog>
                                            <DialogTrigger asChild>
                                                <DropdownMenuItem onSelect={(e) => { e.preventDefault(); setSelectedPayment(payment); }}>
                                                    <Receipt className="mr-2 h-4 w-4" /> {t("View E-Receipt")}
                                                </DropdownMenuItem>
                                            </DialogTrigger>
                                            <DialogContent>
                                                <DialogHeader>
                                                    <DialogTitle>{t("E-Receipt")}</DialogTitle>
                                                    <DialogDescription>Transaction ID: {payment.transactionId}</DialogDescription>
                                                </DialogHeader>
                                                <ScrollArea className="max-h-[60vh] p-1">
                                                    <div className="p-4 border rounded-lg my-4 space-y-4 bg-muted/30">
                                                         {/* E-Receipt Content */}
                                                    </div>
                                                </ScrollArea>
                                            </DialogContent>
                                        </Dialog>
                                        <DropdownMenuItem onSelect={() => handleSendNotification(payment)}>
                                          <Bell className="mr-2 h-4 w-4" /> {t("Notify Payer")}
                                        </DropdownMenuItem>
                                      </DropdownMenuContent>
                                    </DropdownMenu>
                                  )}
                                </TableCell>
                            </TableRow>
                           );

                            if (isMobile) {
                                return <DialogTrigger key={payment.id} asChild>{rowContent}</DialogTrigger>
                            }
                            return rowContent;

                        })}
                      </TableBody>
                    </Table>
                  </div>
                </CardContent>
              </Card>
            </div>
            <div className="hidden md:block md:col-span-2">
                <DetailsPanel
                    payment={selectedPayment}
                    role={role}
                    fisherfolk={fisherfolk}
                    inspections={inspections}
                    orNumber={orNumber}
                    isCertified={isCertified}
                    onOrNumberChange={setOrNumber}
                    onIsCertifiedChange={setIsCertified}
                    onMtoSubmit={handleMtoSubmit}
                    onMaoVerify={handleMaoVerify}
                    onRejectPayment={handleRejectPayment}
                    onEditPayment={handleEditPayment}
                />
            </div>
          </div>
        
        <DialogContent className="md:hidden">
            <DialogHeader>
                <DialogTitle>Payment Details</DialogTitle>
            </DialogHeader>
            <ScrollArea className="max-h-[80vh]">
               <DetailsPanel
                    payment={selectedPayment}
                    role={role}
                    fisherfolk={fisherfolk}
                    inspections={inspections}
                    orNumber={orNumber}
                    isCertified={isCertified}
                    onOrNumberChange={setOrNumber}
                    onIsCertifiedChange={setIsCertified}
                    onMtoSubmit={handleMtoSubmit}
                    onMaoVerify={handleMaoVerify}
                    onRejectPayment={handleRejectPayment}
                    onEditPayment={handleEditPayment}
               />
            </ScrollArea>
        </DialogContent>
      </Dialog>
    </div>
  );
}
