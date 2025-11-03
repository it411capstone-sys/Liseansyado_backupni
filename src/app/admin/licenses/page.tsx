
'use client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useTranslation } from "@/contexts/language-context";
import { Button } from "@/components/ui/button";
import { Search, ListFilter, ArrowUpDown, Eye, Award, QrCode, Printer, ExternalLink, MapPin, MoreHorizontal, ShieldX } from "lucide-react";
import Image from "next/image";
import { useEffect, useState, useMemo, useRef } from "react";
import { collection, onSnapshot, doc, setDoc, query, where, orderBy, getDocs, addDoc, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { License, Registration, Payment, AuditLogAction, Inspection } from "@/lib/types";
import { LicenseTemplate } from "@/components/admin/license-template";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuLabel, DropdownMenuCheckboxItem, DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { format, isBefore } from "date-fns";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/use-auth";

const cantilanBarangays = [
    "Bugsukan", "Buntalid", "Cabangahan", "Cabas-an", "Calagdaan", "Consuelo",
    "General Island", "Linintian", "Lobo", "Magasang", "Magosilom", "Pag-antayan",
    "Palasao", "Parang", "San Pedro", "Tapi", "Tigabong"
];

const createAuditLog = async (userId: string, userName: string, action: AuditLogAction, targetId: string, details?: any) => {
    try {
        await addDoc(collection(db, "auditLogs"), {
            timestamp: new Date(),
            userId: userId,
            userName: userName,
            action: action,
            target: {
                type: 'license',
                id: targetId,
            },
            details: details || {}
        });
    } catch (error) {
        console.error("Error writing audit log: ", error);
    }
};

export default function AdminLicensesPage() {
    const { t } = useTranslation();
    const { toast } = useToast();
    const { user, userData } = useAuth();
    const [licenses, setLicenses] = useState<License[]>([]);
    const [allRegistrations, setAllRegistrations] = useState<Registration[]>([]);
    const [payments, setPayments] = useState<Payment[]>([]);
    const [inspections, setInspections] = useState<Inspection[]>([]);
    const [selectedLicenseForView, setSelectedLicenseForView] = useState<License | null>(null);
    const [selectedLicenseForQr, setSelectedLicenseForQr] = useState<License | null>(null);
    const [selectedLicense, setSelectedLicense] = useState<License | null>(null);

    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilters, setStatusFilters] = useState<string[]>([]);
    const [barangayFilters, setBarangayFilters] = useState<string[]>([]);
    const [sortOption, setSortOption] = useState<string>("issue-desc");
    
    const [isIssuing, setIsIssuing] = useState(false);
    const [issueRegId, setIssueRegId] = useState('');
    
    const printableRef = useRef<HTMLDivElement>(null);
    const qrPrintableRef = useRef<HTMLDivElement>(null);

    const fullSelectedRegistration = useMemo(() => {
        if (!selectedLicenseForView) return null;
        return allRegistrations.find(r => r.id === selectedLicenseForView.registrationId);
    }, [selectedLicenseForView, allRegistrations]);
    
    const fullSelectedInspection = useMemo(() => {
        if (!selectedLicenseForView) return null;
        return inspections.find(i => i.registrationId === selectedLicenseForView.registrationId);
    }, [selectedLicenseForView, inspections]);

    useEffect(() => {
        if (user && userData) {
            createAuditLog(user.uid, userData.displayName, 'ADMIN_PAGE_VIEW', 'licenses');
        }
    }, [user, userData]);

    const handlePrint = () => {
        if (user && userData && selectedLicenseForView) {
            createAuditLog(user.uid, userData.displayName, 'ADMIN_LICENSE_PRINTED', selectedLicenseForView.id);
        }
        const content = printableRef.current;
        if (content) {
            const printWindow = window.open('', '', 'height=800,width=800');
            if (printWindow) {
                printWindow.document.write('<html><head><title>Print License</title>');
                
                const googleFontsLink = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Brygada+1918:ital,wght@0,400;0,500;0,600;0,700;1,400;1,500;1,600;1,700&amp;display=swap">';
                printWindow.document.write(googleFontsLink);

                const styles = Array.from(document.styleSheets)
                    .map(styleSheet => {
                        try {
                            return Array.from(styleSheet.cssRules)
                                .map(rule => rule.cssText)
                                .join('');
                        } catch (e) {
                            console.log('Access to stylesheet %s is denied. Skipping.', styleSheet.href);
                            return '';
                        }
                    })
                    .join('');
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

    const handleQrPrint = () => {
        if (user && userData && selectedLicenseForQr) {
            createAuditLog(user.uid, userData.displayName, 'ADMIN_LICENSE_PRINTED', selectedLicenseForQr.id);
        }
        const content = qrPrintableRef.current;
        if (content) {
            const printWindow = window.open('', '', 'height=800,width=600');
            if (printWindow) {
                printWindow.document.write('<html><head><title>Print QR Code</title>');
                const styles = Array.from(document.styleSheets)
                    .map(styleSheet => {
                        try {
                            return Array.from(styleSheet.cssRules)
                                .map(rule => rule.cssText)
                                .join('');
                        } catch (e) {
                            return '';
                        }
                    })
                    .join('');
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
    
    const handleViewInNewWindow = () => {
        const content = printableRef.current;
        if (content) {
            const newWindow = window.open('', '_blank', 'height=800,width=800');
            if (newWindow) {
                newWindow.document.write('<html><head><title>View License</title>');
                
                // Add Google Fonts
                const googleFontsLink = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Brygada+1918:ital,wght@0,400;0,500;0,600;0,700;1,400;1,500;1,600;1,700&amp;display=swap" data-tag="font">';
                newWindow.document.write(googleFontsLink);

                // Copy all stylesheets from the main document to the new window
                 const styles = Array.from(document.styleSheets)
                    .map(styleSheet => {
                        try {
                            return Array.from(styleSheet.cssRules)
                                .map(rule => rule.cssText)
                                .join('');
                        } catch (e) {
                            return '';
                        }
                    })
                    .join('');
                newWindow.document.write(`<style>${styles}</style></head><body style="background-color: #f1f5f9;">`);
                newWindow.document.write(content.innerHTML);
                newWindow.document.write('</body></html>');
                newWindow.document.close();
            }
        }
    };

    useEffect(() => {
        const licensesQuery = query(collection(db, "licenses"), orderBy("issueDate", "desc"));
        const unsubLicenses = onSnapshot(licensesQuery, (snapshot) => {
            const licensesData: License[] = [];
            snapshot.forEach((doc) => {
                licensesData.push({ id: doc.id, ...doc.data() } as License);
            });
            setLicenses(licensesData);
        });

        const regQuery = query(collection(db, "registrations"));
        const unsubRegistrations = onSnapshot(regQuery, (snapshot) => {
            const regsData: Registration[] = [];
            snapshot.forEach((doc) => {
                 regsData.push({ id: doc.id, ...doc.data() } as Registration);
            });

            const renewalQuery = query(collection(db, "licenseRenewals"));
            const unsubRenewals = onSnapshot(renewalQuery, (renewalSnapshot) => {
                const renewalsData: Registration[] = [];
                renewalSnapshot.forEach(doc => {
                    renewalsData.push({id: doc.id, ...doc.data()} as Registration)
                });
                setAllRegistrations([...regsData, ...renewalsData]);
            });
            
            return () => unsubRenewals();
        });


        const unsubPayments = onSnapshot(collection(db, "payments"), (snapshot) => {
            const paymentsData: Payment[] = [];
            snapshot.forEach((doc) => {
                paymentsData.push({ id: doc.id, ...doc.data() } as Payment);
            });
            setPayments(paymentsData);
        });

        const unsubInspections = onSnapshot(collection(db, "inspections"), (snapshot) => {
            const inspectionsData: Inspection[] = [];
            snapshot.forEach((doc) => {
                inspectionsData.push({ id: doc.id, ...doc.data() } as Inspection);
            });
            setInspections(inspectionsData);
        });


        return () => {
            unsubLicenses();
            unsubRegistrations();
            unsubPayments();
            unsubInspections();
        };
    }, []);

    const eligibleForIssuance = useMemo(() => {
        const paidRegistrationIds = new Set(payments.filter(p => p.status === 'Paid').map(p => p.registrationId));
        const licensedRegistrationIds = new Set(licenses.map(l => l.registrationId));
        return allRegistrations.filter(r => 
            r.status === 'Approved' && 
            paidRegistrationIds.has(r.id) &&
            !licensedRegistrationIds.has(r.id)
        );
    }, [allRegistrations, payments, licenses]);
    
    const filteredLicenses = useMemo(() => {
        let filtered = licenses.map(license => {
            const isExpired = isBefore(new Date(license.expiryDate), new Date());
            const currentStatus = license.status === 'Revoked' ? 'Revoked' : isExpired ? 'Expired' : 'Active';
            return { ...license, status: currentStatus };
        }).filter(license => {
            const searchLower = searchTerm.toLowerCase();
            const matchesSearch = 
                (license.name && license.name.toLowerCase().includes(searchLower)) ||
                (license.id && license.id.toLowerCase().includes(searchLower)) ||
                (license.registrationId && license.registrationId.toLowerCase().includes(searchLower));

            const matchesStatus = statusFilters.length === 0 || statusFilters.includes(license.status);
            
            const matchesBarangay = 
                barangayFilters.length === 0 ||
                barangayFilters.some(barangay => {
                    if (!license.address) return false;
                    if (barangay === 'Outside Cantilan') {
                        return !cantilanBarangays.some(cb => license.address.includes(cb));
                    }
                    return license.address.includes(barangay);
                });

            return matchesSearch && matchesStatus && matchesBarangay;
        });
        
        return filtered.sort((a,b) => {
             switch (sortOption) {
                case 'issue-desc':
                    return new Date(b.issueDate).getTime() - new Date(a.issueDate).getTime();
                case 'issue-asc':
                    return new Date(a.issueDate).getTime() - new Date(b.issueDate).getTime();
                case 'expiry-desc':
                    return new Date(b.expiryDate).getTime() - new Date(a.expiryDate).getTime();
                case 'expiry-asc':
                    return new Date(a.expiryDate).getTime() - new Date(b.expiryDate).getTime();
                default:
                    return new Date(b.issueDate).getTime() - new Date(a.issueDate).getTime();
            }
        });
    }, [licenses, searchTerm, statusFilters, barangayFilters, sortOption]);
    
    const handleStatusFilterChange = (status: string) => {
        setStatusFilters((prev) =>
          prev.includes(status)
            ? prev.filter((s) => s !== status)
            : [...prev, status]
        );
    };

    const handleBarangayFilterChange = (barangay: string) => {
        setBarangayFilters((prev) =>
          prev.includes(barangay)
            ? prev.filter((b) => b !== barangay)
            : [...prev, barangay]
        );
    };

    const getStatusBadgeVariant = (status: License['status']) => {
        switch(status) {
            case 'Active': return 'default';
            case 'Expired': return 'destructive';
            case 'Revoked': return 'destructive';
            default: return 'outline';
        }
    };
    
    const handleIssueLicense = async () => {
        if (!issueRegId || !user || !userData) {
            toast({ variant: "destructive", title: "No Registration Selected", description: "Please select a registration to issue a license for." });
            return;
        }
        
        setIsIssuing(true);
        const registration = allRegistrations.find(r => r.id === issueRegId);
        const payment = payments.find(p => p.registrationId === issueRegId && p.status === 'Paid');

        if (!registration || !payment) {
            toast({ variant: "destructive", title: "Data Not Found", description: "Could not find the selected registration or a corresponding paid payment." });
            setIsIssuing(false);
            return;
        }

        const licenseId = `LIC-${registration.type.toUpperCase()}-${payment.transactionId}`;
        
        const newLicense: License = {
            id: licenseId,
            registrationId: registration.id,
            name: registration.ownerName,
            type: registration.type,
            issueDate: format(new Date(), "yyyy-MM-dd"),
            expiryDate: format(new Date(new Date().getFullYear(), 11, 31), "yyyy-MM-dd"),
            status: 'Active',
            ownerEmail: registration.email,
            contact: registration.contact,
            address: registration.address,
        };

        try {
            await setDoc(doc(db, "licenses", licenseId), newLicense);
            await createAuditLog(user.uid, userData.displayName, 'ADMIN_LICENSE_ISSUED', newLicense.id);
            
            const notificationMessage = `Congratulations! Your e-license (${newLicense.id}) is now available in your portal. You can claim your physical license and QR code sticker at the Municipal Agriculture Office (MAO).`;

            await addDoc(collection(db, "notifications"), {
                userId: newLicense.ownerEmail,
                date: new Date().toISOString(),
                title: "Your License is Ready!",
                message: notificationMessage,
                isRead: false,
                type: 'Success',
                category: 'License',
            });

            toast({ title: "License Issued", description: `Successfully issued license ${licenseId} for ${registration.ownerName}.` });
            setIssueRegId('');
        } catch (error) {
            console.error("Error issuing license:", error);
            toast({ variant: "destructive", title: "Issuing Failed", description: "Could not create the license document." });
        } finally {
            setIsIssuing(false);
        }
    };
    
    const handleRevokeLicense = async (license: License) => {
        if (!user || !userData) {
            toast({ variant: "destructive", title: "Authentication Error" });
            return;
        }
        try {
            const licenseRef = doc(db, "licenses", license.id);
            await updateDoc(licenseRef, { status: 'Revoked' });
            await createAuditLog(user.uid, userData.displayName, 'ADMIN_LICENSE_REVOKED', license.id);
            toast({
                title: "License Revoked",
                description: `License ${license.id} has been revoked.`,
            });
        } catch (error) {
            console.error("Error revoking license: ", error);
            toast({ variant: "destructive", title: "Error", description: "Could not revoke the license." });
        }
    };


  return (
    <Dialog onOpenChange={(open) => {
        if (!open) {
            setSelectedLicenseForView(null);
            setSelectedLicenseForQr(null);
        }
    }}>
        <div className="flex-1 space-y-8 p-4 md:p-8 pt-6">
            <Card>
                <CardHeader>
                    <CardTitle>{t("Issue New License")}</CardTitle>
                    <CardDescription>{t("Manually issue a license for an approved and paid registration.")}</CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col sm:flex-row gap-4 items-end">
                    <div className="grid gap-2 flex-1 w-full">
                        <Label htmlFor="registration-select">{t("Select Paid & Approved Registration")}</Label>
                        <Select value={issueRegId} onValueChange={setIssueRegId}>
                            <SelectTrigger id="registration-select">
                                <SelectValue placeholder={t("Select a registration...")} />
                            </SelectTrigger>
                            <SelectContent>
                                {eligibleForIssuance.map(reg => (
                                    <SelectItem key={reg.id} value={reg.id}>
                                        {reg.id} - {reg.ownerName} ({reg.vesselName || reg.gearType})
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <Button onClick={handleIssueLicense} disabled={isIssuing || !issueRegId}>
                        <Award className="mr-2 h-4 w-4" />
                        {isIssuing ? t("Issuing...") : t("Issue License")}
                    </Button>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>{t("Issued Licenses")}</CardTitle>
                    <CardDescription>{t("View and manage all official fishing licenses.")}</CardDescription>
                    <div className="flex flex-col sm:flex-row items-center gap-2 pt-4">
                        <div className="relative flex-1 w-full">
                            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                            <Input
                            placeholder={t("Search by name, license, or registration ID...")}
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="pl-8"
                            />
                        </div>
                        <div className="flex flex-wrap gap-2 w-full sm:w-auto">
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button variant="outline" className="gap-1 flex-1">
                                        <ListFilter className="h-4 w-4" />
                                        <span>{t("Filter by Status")}</span>
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                    <DropdownMenuLabel>{t("Filter by Status")}</DropdownMenuLabel>
                                    {(['Active', 'Expired', 'Revoked'] as const).map(status => (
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
                                        <MapPin className="h-4 w-4" />
                                        <span>{t("Barangay")}</span>
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                    <DropdownMenuLabel>{t("Filter by Barangay")}</DropdownMenuLabel>
                                    {cantilanBarangays.map(barangay => (
                                        <DropdownMenuCheckboxItem
                                            key={barangay}
                                            checked={barangayFilters.includes(barangay)}
                                            onCheckedChange={() => handleBarangayFilterChange(barangay)}
                                        >
                                            {t(barangay)}
                                        </DropdownMenuCheckboxItem>
                                    ))}
                                    <DropdownMenuSeparator />
                                     <DropdownMenuCheckboxItem
                                        key="outside"
                                        checked={barangayFilters.includes("Outside Cantilan")}
                                        onCheckedChange={() => handleBarangayFilterChange("Outside Cantilan")}
                                    >
                                        {t("Outside Cantilan")}
                                    </DropdownMenuCheckboxItem>
                                </DropdownMenuContent>
                            </DropdownMenu>
                                <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button variant="outline" className="gap-1 flex-1">
                                        <ArrowUpDown className="h-4 w-4" />
                                        <span>{t("Sort by")}</span>
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                    <DropdownMenuLabel>{t("Sort by")}</DropdownMenuLabel>
                                    <DropdownMenuItem onSelect={() => setSortOption('issue-desc')}>{t("Issue Date: Newest")}</DropdownMenuItem>
                                    <DropdownMenuItem onSelect={() => setSortOption('issue-asc')}>{t("Issue Date: Oldest")}</DropdownMenuItem>
                                    <DropdownMenuItem onSelect={() => setSortOption('expiry-desc')}>{t("Expiry Date: Newest")}</DropdownMenuItem>
                                    <DropdownMenuItem onSelect={() => setSortOption('expiry-asc')}>{t("Expiry Date: Oldest")}</DropdownMenuItem>
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </div>
                    </div>
                </CardHeader>
                <CardContent>
                    <div className="rounded-md border">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>{t("License ID")}</TableHead>
                                    <TableHead>{t("Owner")}</TableHead>
                                    <TableHead>{t("Type")}</TableHead>
                                    <TableHead>{t("Status")}</TableHead>
                                    <TableHead className="text-right">{t("Actions")}</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filteredLicenses.map(license => (
                                    <TableRow 
                                        key={license.id} 
                                        onClick={() => {
                                            setSelectedLicense(license);
                                            if (user && userData) {
                                                createAuditLog(user.uid, userData.displayName, 'ADMIN_LICENSE_VIEWED', license.id);
                                            }
                                        }} 
                                        className="cursor-pointer" 
                                        data-state={selectedLicense?.id === license.id ? 'selected' : ''}
                                    >
                                        <TableCell className="font-mono text-xs">{license.id}</TableCell>
                                        <TableCell className="font-medium">{license.name}</TableCell>
                                        <TableCell>{t(license.type)}</TableCell>
                                        <TableCell>
                                            <Badge variant={getStatusBadgeVariant(license.status)}>{t(license.status)}</Badge>
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <DropdownMenu>
                                                <DropdownMenuTrigger asChild>
                                                    <Button variant="ghost" size="icon" className="h-8 w-8">
                                                        <MoreHorizontal className="h-4 w-4" />
                                                    </Button>
                                                </DropdownMenuTrigger>
                                                <DropdownMenuContent align="end">
                                                    <DropdownMenuLabel>Actions</DropdownMenuLabel>
                                                    <DialogTrigger asChild>
                                                        <DropdownMenuItem onSelect={() => setSelectedLicenseForView(license)}>
                                                            <Eye className="mr-2 h-4 w-4" /> View License
                                                        </DropdownMenuItem>
                                                    </DialogTrigger>
                                                    <DialogTrigger asChild>
                                                        <DropdownMenuItem onSelect={() => setSelectedLicenseForQr(license)}>
                                                            <QrCode className="mr-2 h-4 w-4" /> View QR
                                                        </DropdownMenuItem>
                                                    </DialogTrigger>
                                                    <DropdownMenuSeparator />
                                                    <AlertDialog>
                                                        <AlertDialogTrigger asChild>
                                                            <DropdownMenuItem
                                                                className="text-destructive focus:bg-destructive/10 focus:text-destructive"
                                                                onSelect={(e) => e.preventDefault()}
                                                                disabled={license.status === 'Revoked'}
                                                            >
                                                                <ShieldX className="mr-2 h-4 w-4" /> Revoke
                                                            </DropdownMenuItem>
                                                        </AlertDialogTrigger>
                                                        <AlertDialogContent>
                                                            <AlertDialogHeader>
                                                                <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                                                                <AlertDialogDescription>
                                                                    This will permanently revoke license <span className="font-mono font-bold">{license.id}</span>. This action cannot be undone.
                                                                </AlertDialogDescription>
                                                            </AlertDialogHeader>
                                                            <AlertDialogFooter>
                                                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                                                <AlertDialogAction onClick={() => handleRevokeLicense(license)}>Revoke</AlertDialogAction>
                                                            </AlertDialogFooter>
                                                        </AlertDialogContent>
                                                    </AlertDialog>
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
        <DialogContent className={cn(
            "printable-area",
            selectedLicenseForView ? "max-w-4xl" : "sm:max-w-md"
        )}>
            <DialogHeader className="no-print">
                 <DialogTitle>
                    {selectedLicenseForView && t("License Details")}
                    {selectedLicenseForQr && "Registration QR Code"}
                </DialogTitle>
            </DialogHeader>
            {selectedLicenseForView && fullSelectedRegistration &&
                <>
                    <ScrollArea className="max-h-[80vh]">
                        <LicenseTemplate ref={printableRef} license={selectedLicenseForView} registration={fullSelectedRegistration} inspection={fullSelectedInspection} />
                    </ScrollArea>
                    <div className="flex justify-end gap-2 pt-4 no-print">
                        <Button onClick={handleViewInNewWindow} variant="outline"><ExternalLink className="mr-2 h-4 w-4"/>View in New Window</Button>
                        <Button onClick={handlePrint}><Printer className="mr-2 h-4 w-4"/>Print</Button>
                    </div>
                </>
            }
            {selectedLicenseForQr &&
                <div ref={qrPrintableRef}>
                    <div className="bg-white p-6 rounded-lg shadow-md max-w-sm mx-auto text-black">
                        <h2 className="text-2xl font-bold text-center tracking-wider">SCAN HERE</h2>
                        <div className="bg-primary/10 p-4 rounded-lg mt-4">
                             <Image 
                                src={`https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(`${window.location.origin}/profile/${selectedLicenseForQr.registrationId}`)}&bgcolor=ffffff`}
                                width={250} 
                                height={250} 
                                alt={`QR Code for ${selectedLicenseForQr.registrationId}`} 
                                className="mx-auto"
                            />
                        </div>
                        <div className="text-center mt-4">
                            <p className="font-semibold text-lg">{selectedLicenseForQr.name}</p>
                            <p className="text-sm text-muted-foreground">{selectedLicenseForQr.type} License</p>
                            <p className="text-lg font-mono tracking-wider mt-1">{selectedLicenseForQr.id}</p>
                        </div>
                    </div>
                     <Button onClick={handleQrPrint} className="mt-4 w-full no-print">
                        <Printer className="mr-2 h-4 w-4"/>
                        {t("Print QR Code")}
                    </Button>
                </div>
            }
        </DialogContent>
    </Dialog>
  );
}
