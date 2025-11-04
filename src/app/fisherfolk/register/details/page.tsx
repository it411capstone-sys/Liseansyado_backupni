
'use client';
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { useState, useEffect, useRef } from "react";
import { collection, onSnapshot, doc, setDoc, addDoc, getDocs } from "firebase/firestore";
import { db, storage } from "@/lib/firebase";
import { ref, uploadBytes, getDownloadURL } from "firebase/storage";
import { compressImage } from "@/lib/image-compression";

import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FileCheck2, Upload, X, ArrowLeft, Loader2 } from "lucide-react";
import { useTranslation } from "@/contexts/language-context";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogClose } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import Image from "next/image";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useAuth } from "@/hooks/use-auth";
import type { Registration, AuditLogAction } from "@/lib/types";
import { useRouter, usePathname } from "next/navigation";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";

const formSchema = z.object({
  registrationType: z.enum(["vessel", "gear"], { required_error: "You need to select a registration type."}),
  vesselId: z.string().optional(),
  vesselName: z.string().optional(),
  vesselType: z.string().optional(),
  horsePower: z.string().optional(),
  engineMake: z.string().optional(),
  engineSerialNumber: z.string().optional(),
  grossTonnage: z.string().optional(),
  length: z.string().optional(),
  breadth: z.string().optional(),
  depth: z.string().optional(),
  placeBuilt: z.string().optional(),
  materialUsed: z.string().optional(),
  homePort: z.string().optional(),
  mfvrNo: z.string().optional(),
  ssensNo: z.string().optional(),
  mgClearanceNo: z.string().optional(),
  gearId: z.string().optional(),
  gearType: z.string().optional(),
  specifications: z.string().optional(),
  ownerName: z.string(),
  email: z.string(),
  contact: z.string(),
  address: z.string(),
  fishrNo: z.string().optional(),
  avatarFile: z.any().optional(),
}).superRefine((data, ctx) => {
    if (data.registrationType === 'vessel') {
        if (!data.vesselName) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Vessel name is required.", path: ["vesselName"] });
        if (!data.vesselType) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Vessel type is required.", path: ["vesselType"] });
    }

    if (data.registrationType === 'gear') {
        if (!data.gearType) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Gear type is required.", path: ["gearType"] });
        if (!data.specifications) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Specifications are required.", path: ["specifications"] });
    }
});

const stationaryGears = [
    "Shrimp trap (Tigbacoe)",
    "Tidal trap (Taba)",
    "Fish corral (Taba)",
    "Filter net (General)",
    "Filter net Winged type (Saluran)",
    "Filter net Non-winged, deep-water type (Tangab)",
    "Filter net Non-winged, shallow-water type (Tangab)",
    "Lift net, lighted (Bintahan)",
    "Lift net, baited (Batak-batak)",
    "Barrier Net",
    "Barrier net (Sagpang)",
];

const nonStationaryGears = [
    "Pots (Panggal, Timing, Bubo)",
    "Crab liftnet (Bintol)",
    "Gillnets (Panti)",
    "Trammel net (Pakalot, Palubog)",
    "Drive-in net (Ugnat)",
    "Drive-in net (Sigbi)",
    "Seine (Hila-hila, Panabyosan)",
    "Push net (Sagudsong)",
    "Net with shelter (Gango)",
    "Line fishing (Taplik, Tiwtiw, Kitang)",
    "Scoop net (Panadyap hipon, Sibot)",
    "Dredge (Sudsud)",
    "Modified scythe (Karet)",
    "Spear (Pana)",
];


const createAuditLog = async (userId: string, userName: string, action: AuditLogAction, targetId: string) => {
    try {
        await addDoc(collection(db, "auditLogs"), {
            timestamp: new Date(),
            userId: userId,
            userName: userName,
            action: action,
            target: {
                type: 'registration',
                id: targetId,
            },
            details: {}
        });
    } catch (error) {
        console.error("Error writing audit log: ", error);
    }
};

type RegistrationTypeToggleProps = {
    active: 'vessel' | 'gear';
    onVesselClick: () => void;
    onGearClick: () => void;
};

function RegistrationTypeToggle({ active, onVesselClick, onGearClick }: RegistrationTypeToggleProps) {
  const { t } = useTranslation();
  return (
    <div className="relative flex w-full max-w-xs rounded-full border border-input p-1 mx-auto">
      <div
        className={cn(
          'absolute top-1 left-1 h-10 w-[calc(50%-0.25rem)] rounded-full bg-gradient-to-r from-primary to-accent transition-transform duration-300 ease-in-out',
          active === 'gear' && 'translate-x-[calc(100%-0.1rem)]'
        )}
      />
      <button
        type="button"
        onClick={onVesselClick}
        className={cn(
          'z-10 w-1/2 rounded-full py-2.5 text-sm font-medium transition-colors',
          active === 'vessel' ? 'text-white' : 'text-foreground'
        )}
      >
        {t("Vessel")}
      </button>
      <button
        type="button"
        onClick={onGearClick}
        className={cn(
          'z-10 w-1/2 rounded-full py-2.5 text-sm font-medium transition-colors',
          active === 'gear' ? 'text-white' : 'text-foreground'
        )}
      >
        {t("Fishing Gear")}
      </button>
    </div>
  );
}

interface FisherfolkRegisterDetailsPageProps {
  ownerInfo: {
    ownerName: string;
    email: string;
    contact: string;
    address: string;
    fishrNo?: string | null;
    avatarFile?: File | string | null;
  };
  onBack: () => void;
  onRegistrationComplete?: (registration: Registration) => void;
}


export default function FisherfolkRegisterDetailsPage({ ownerInfo, onBack, onRegistrationComplete }: FisherfolkRegisterDetailsPageProps) {
  const { t } = useTranslation();
  const { user, userData } = useAuth();
  const [registrationType, setRegistrationType] = useState<'vessel' | 'gear'>('vessel');
  const [photos, setPhotos] = useState<File[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();
  const [isSummaryOpen, setIsSummaryOpen] = useState(false);
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const router = useRouter();
  const pathname = usePathname();
  const isCaravan = pathname.includes('/admin/caravan');

  useEffect(() => {
    const collectionName = isCaravan ? "caravan" : "registrations";
    const unsub = onSnapshot(collection(db, collectionName), (snapshot) => {
      const regs: Registration[] = [];
      snapshot.forEach((doc) => regs.push(doc.data() as Registration));
      setRegistrations(regs);
    });
    return () => unsub();
  }, [isCaravan]);

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      registrationType: "vessel",
      ownerName: ownerInfo.ownerName,
      email: ownerInfo.email,
      contact: ownerInfo.contact,
      address: ownerInfo.address,
      fishrNo: ownerInfo.fishrNo || "",
      avatarFile: ownerInfo.avatarFile,
      vesselId: "",
      vesselName: "",
      vesselType: "",
      horsePower: "",
      engineMake: "",
      engineSerialNumber: "",
      grossTonnage: "",
      length: "",
      breadth: "",
      depth: "",
      placeBuilt: "",
      materialUsed: "",
      homePort: "",
      mfvrNo: "",
      ssensNo: "",
      mgClearanceNo: "",
      gearId: "",
      gearType: "",
      specifications: "",
    },
  });
  
  useEffect(() => {
    const { length, breadth, depth, vesselType } = form.watch();
    if (registrationType === 'vessel') {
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
            form.setValue('grossTonnage', gt.toFixed(2));
        }
    }
  }, [form.watch('length'), form.watch('breadth'), form.watch('depth'), form.watch('vesselType'), registrationType, form]);

  useEffect(() => {
    const getNextId = (prefix: string, type: 'Vessel' | 'Gear') => {
        const relevantRegistrations = registrations.filter(r => r.type === type);
        if (relevantRegistrations.length === 0) {
            return `${prefix}-${String(1).padStart(4, '0')}`;
        }
        const maxId = relevantRegistrations.reduce((max, reg) => {
            const currentNum = parseInt(reg.id.split('-')[1] || '0', 10);
            return currentNum > max ? currentNum : max;
        }, 0);
        return `${prefix}-${String(maxId + 1).padStart(4, '0')}`;
    };

    form.setValue('registrationType', registrationType);
    
    const vesselId = registrationType === 'vessel' ? getNextId('VES', 'Vessel') : '';
    const gearId = registrationType === 'gear' ? getNextId('GEAR', 'Gear') : '';

    form.reset({
      ...form.getValues(),
      registrationType: registrationType,
      vesselId,
      gearId,
      vesselName: "",
      vesselType: "",
      horsePower: "",
      engineMake: "",
      engineSerialNumber: "",
      grossTonnage: "",
      length: "",
      breadth: "",
      depth: "",
      placeBuilt: "",
      materialUsed: "",
      homePort: "",
      mfvrNo: "",
      ssensNo: "",
      mgClearanceNo: "",
      gearType: "",
      specifications: "",
    });
  }, [registrationType, form, registrations]);

  const handleRegistrationTypeChange = (type: 'vessel' | 'gear') => {
      setRegistrationType(type);
  }
  
    const handlePhotoUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
        if (event.target.files) {
            setPhotos(prev => [...prev, ...Array.from(event.target.files!)]);
        }
    };

    const removePhoto = (index: number) => {
        setPhotos(prev => prev.filter((_, i) => i !== index));
    };


  async function onSubmit(values: z.infer<typeof formSchema>) {
    if (!isCaravan && (!userData || !user)) {
        toast({
            variant: "destructive",
            title: "Not logged in",
            description: "You must be logged in to register.",
        });
        return;
    }

    if (!values.avatarFile) {
        toast({
            variant: "destructive",
            title: "Fisherfolk Photo Missing",
            description: "Please upload a photo of the fisherfolk.",
        });
        return;
    }

    if (photos.length === 0) {
        toast({
            variant: "destructive",
            title: "Gear/Vessel Photo Missing",
            description: "Please upload at least one photo of the gear or vessel.",
        });
        return;
    }
    
    setIsSubmitting(true);
    
    const collectionName = isCaravan ? "caravan" : "registrations";
    const registrationId = values.registrationType === 'vessel' ? values.vesselId! : values.gearId!;
    const photoUrls: string[] = [];
    let avatarUrl: string | null = null;

    try {
        if (values.avatarFile) {
            // Check if avatarFile is a File object before trying to compress
            if (values.avatarFile instanceof File) {
                const compressedAvatar = await compressImage(values.avatarFile);
                const avatarStoragePath = `${collectionName}/${registrationId}/avatar.jpg`;
                const avatarRef = ref(storage, avatarStoragePath);
                await uploadBytes(avatarRef, compressedAvatar);
                avatarUrl = await getDownloadURL(avatarRef);
            } else if (typeof values.avatarFile === 'string') {
                // It's already a URL, so just use it
                avatarUrl = values.avatarFile;
            }
        }

        for (const photo of photos) {
            const compressedPhoto = await compressImage(photo);
            const storagePath = `${collectionName}/${registrationId}/${compressedPhoto.name}`;
            const photoRef = ref(storage, storagePath);
            await uploadBytes(photoRef, compressedPhoto);
            const url = await getDownloadURL(photoRef);
            photoUrls.push(url);
        }

        const newRegistration: Registration = {
            id: registrationId,
            ownerId: user?.uid || 'caravan_admin',
            ownerName: values.ownerName,
            email: values.email,
            contact: values.contact,
            address: values.address,
            vesselName: values.vesselName || 'N/A',
            gearType: values.registrationType === 'vessel' ? 'N/A' : values.gearType!,
            type: values.registrationType === 'vessel' ? 'Vessel' : 'Gear',
            registrationDate: new Date().toISOString().split('T')[0],
            expiryDate: new Date(new Date().getFullYear(), 11, 31).toISOString().split('T')[0],
            status: 'Pending',
            vesselDetails: values.registrationType === 'vessel' ? `Name: ${values.vesselName}, Type: ${values.vesselType}, HP: ${values.horsePower}, Make: ${values.engineMake}, S/N: ${values.engineSerialNumber}, GT: ${values.grossTonnage}, L: ${values.length}, B: ${values.breadth}, D: ${values.depth}, Place Built: ${values.placeBuilt}, Material: ${values.materialUsed}, Home Port: ${values.homePort}, MFVR NO: ${values.mfvrNo}, SSENS NO: ${values.ssensNo}, MG Clearance NO: ${values.mgClearanceNo}` : 'N/A',
            fishingGearDetails: values.registrationType === 'gear' ? `Type: ${values.gearType}, Specs: ${values.specifications}` : 'N/A',
            fishermanProfile: `FishR No: ${values.fishrNo}`,
            history: [{ action: 'Submitted', date: new Date().toISOString().split('T')[0], actor: values.ownerName }],
            boatrVerified: !!values.fishrNo,
            fishrVerified: !!values.fishrNo,
            photos: photoUrls,
            vesselType: values.vesselType,
            horsePower: values.horsePower,
            engineMake: values.engineMake,
            engineSerialNumber: values.engineSerialNumber,
            grossTonnage: values.grossTonnage,
            length: values.length,
            breadth: values.breadth,
            depth: values.depth,
            placeBuilt: values.placeBuilt,
            materialUsed: values.materialUsed,
            homePort: values.homePort,
            mfvrNo: values.mfvrNo,
            ssensNo: values.ssensNo,
            mgClearanceNo: values.mgClearanceNo,
            specifications: values.specifications,
            avatarUrl: avatarUrl || undefined,
        };
        
        await setDoc(doc(db, collectionName, registrationId), newRegistration);
        
        if (onRegistrationComplete) {
            onRegistrationComplete(newRegistration);
        }

        if (!isCaravan) {
            await addDoc(collection(db, "adminNotifications"), {
                date: new Date().toISOString(),
                title: "New Registration",
                message: `${values.ownerName} submitted a new ${values.registrationType} registration for "${values.vesselName || values.gearType}".`,
                category: 'Registration',
                isRead: false,
                link: `/admin/registrations?id=${registrationId}`
            });

            await createAuditLog(user!.uid, userData!.displayName, 'FISHERFOLK_REGISTRATION_SUBMITTED', registrationId);
        }


        toast({
            title: "Registration Submitted!",
            description: "Your registration details have been submitted for review.",
        });

        setIsSummaryOpen(false);
        if (!isCaravan) {
            router.push('/fisherfolk/my-registrations');
        }

    } catch (error) {
        console.error("Registration submission error: ", error);
        toast({
            variant: "destructive",
            title: "Submission Failed",
            description: "There was an error submitting your registration. Please try again.",
        });
    } finally {
        setIsSubmitting(false);
    }
  }
  
  const formValues = form.watch();

  return (
    <Dialog open={isSummaryOpen} onOpenChange={setIsSummaryOpen}>
      <div className="container mx-auto max-w-4xl p-4 md:p-8">
        <div className="space-y-2 mb-8">
          <h1 className="text-3xl font-bold font-headline tracking-tight">{t("New Registration")}</h1>
          <p className="text-muted-foreground">
            {t("Provide the details for your vessel or fishing gear.")}
          </p>
        </div>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(() => setIsSummaryOpen(true))} className="space-y-8">
            
            <RegistrationTypeToggle 
                active={registrationType}
                onVesselClick={() => handleRegistrationTypeChange('vessel')}
                onGearClick={() => handleRegistrationTypeChange('gear')}
            />
            
            <Card>
              <CardHeader>
                <CardTitle>{registrationType === 'vessel' ? t("Vessel Details") : t("Fishing Gear Details")}</CardTitle>
              </CardHeader>
              <CardContent>
                {registrationType === 'vessel' ? (
                  <div className="space-y-4">
                    <div className="grid md:grid-cols-3 gap-4">
                      <FormField control={form.control} name="vesselId" render={({ field }) => (
                        <FormItem>
                          <FormLabel>{t("Vessel ID")}</FormLabel>
                          <FormControl><Input {...field} readOnly className="bg-muted" /></FormControl>
                          <FormMessage />
                        </FormItem>
                      )} />
                      <FormField control={form.control} name="vesselType" render={({ field }) => (
                        <FormItem>
                          <FormLabel>{t("Vessel Type")}</FormLabel>
                          <FormControl><Input placeholder="e.g., Motorized Banca" {...field} /></FormControl>
                          <FormMessage />
                        </FormItem>
                      )} />
                       <FormField control={form.control} name="vesselName" render={({ field }) => (
                        <FormItem>
                            <FormLabel>{t("Vessel Name")}</FormLabel>
                            <FormControl><Input placeholder="e.g., Queen Tuna" {...field} /></FormControl>
                            <FormMessage />
                        </FormItem>
                      )} />
                    </div>
                    <div className="grid md:grid-cols-3 gap-4">
                      <FormField control={form.control} name="horsePower" render={({ field }) => (
                        <FormItem>
                          <FormLabel>{t("Horse Power")}</FormLabel>
                          <FormControl><Input placeholder="e.g., 16 HP" {...field} /></FormControl>
                          <FormMessage />
                        </FormItem>
                      )} />
                      <FormField control={form.control} name="engineMake" render={({ field }) => (
                        <FormItem>
                          <FormLabel>{t("Engine Make")}</FormLabel>
                          <FormControl><Input placeholder="e.g., Yamaha" {...field} /></FormControl>
                          <FormMessage />
                        </FormItem>
                      )} />
                      <FormField control={form.control} name="engineSerialNumber" render={({ field }) => (
                        <FormItem>
                          <FormLabel>{t("Engine Serial No.")}</FormLabel>
                          <FormControl><Input placeholder="e.g., YMH12345" {...field} /></FormControl>
                          <FormMessage />
                        </FormItem>
                      )} />
                    </div>
                    <div className="grid md:grid-cols-4 gap-4">
                      <FormField control={form.control} name="grossTonnage" render={({ field }) => (
                        <FormItem>
                          <FormLabel>{t("Gross Tonnage")}</FormLabel>
                          <FormControl><Input placeholder="e.g., 3 GT" {...field} readOnly className="bg-muted"/></FormControl>
                          <FormMessage />
                        </FormItem>
                      )} />
                      <FormField control={form.control} name="length" render={({ field }) => (
                        <FormItem>
                          <FormLabel>{t("Length")}</FormLabel>
                          <FormControl><Input placeholder="e.g., 15m" {...field} /></FormControl>
                          <FormMessage />
                        </FormItem>
                      )} />
                      <FormField control={form.control} name="breadth" render={({ field }) => (
                        <FormItem>
                          <FormLabel>{t("Breadth")}</FormLabel>
                          <FormControl><Input placeholder="e.g., 3m" {...field} /></FormControl>
                          <FormMessage />
                        </FormItem>
                      )} />
                       <FormField control={form.control} name="depth" render={({ field }) => (
                        <FormItem>
                          <FormLabel>{t("Depth")}</FormLabel>
                          <FormControl><Input placeholder="e.g., 1.5m" {...field} /></FormControl>
                          <FormMessage />
                        </FormItem>
                      )} />
                    </div>
                     <div className="grid md:grid-cols-2 gap-4">
                      <FormField control={form.control} name="placeBuilt" render={({ field }) => (
                        <FormItem>
                          <FormLabel>Place Built</FormLabel>
                          <FormControl><Input placeholder="e.g., Cantilan" {...field} /></FormControl>
                        </FormItem>
                      )} />
                      <FormField control={form.control} name="materialUsed" render={({ field }) => (
                        <FormItem>
                          <FormLabel>Material Used</FormLabel>
                          <FormControl><Input placeholder="e.g., Wood" {...field} /></FormControl>
                        </FormItem>
                      )} />
                       <FormField control={form.control} name="homePort" render={({ field }) => (
                        <FormItem>
                          <FormLabel>Home Port</FormLabel>
                          <FormControl><Input placeholder="e.g., Consuelo Port" {...field} /></FormControl>
                        </FormItem>
                      )} />
                      <FormField control={form.control} name="mfvrNo" render={({ field }) => (
                        <FormItem>
                          <FormLabel>MFVR No.</FormLabel>
                          <FormControl><Input {...field} /></FormControl>
                        </FormItem>
                      )} />
                       <FormField control={form.control} name="ssensNo" render={({ field }) => (
                        <FormItem>
                          <FormLabel>SSENS No.</FormLabel>
                          <FormControl><Input {...field} /></FormControl>
                        </FormItem>
                      )} />
                      <FormField control={form.control} name="mgClearanceNo" render={({ field }) => (
                        <FormItem>
                          <FormLabel>MG Clearance No.</FormLabel>
                          <FormControl><Input {...field} /></FormControl>
                        </FormItem>
                      )} />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="grid md:grid-cols-2 gap-4">
                      <FormField control={form.control} name="gearId" render={({ field }) => (
                        <FormItem>
                          <FormLabel>{t("Gear ID")}</FormLabel>
                          <FormControl><Input {...field} readOnly className="bg-muted"/></FormControl>
                          <FormMessage />
                        </FormItem>
                      )} />
                      <FormField
                          control={form.control}
                          name="gearType"
                          render={({ field }) => (
                              <FormItem>
                                  <FormLabel>{t("Gear Type")}</FormLabel>
                                  <Select onValueChange={field.onChange} defaultValue={field.value}>
                                      <FormControl>
                                          <SelectTrigger>
                                              <SelectValue placeholder="Select a gear type" />
                                          </SelectTrigger>
                                      </FormControl>
                                      <SelectContent>
                                          <SelectGroup>
                                              <SelectLabel>Stationary Fishing Gears</SelectLabel>
                                              {stationaryGears.map(gear => <SelectItem key={gear} value={gear}>{gear}</SelectItem>)}
                                          </SelectGroup>
                                           <SelectGroup>
                                              <SelectLabel>Non-stationary Fishing Gears</SelectLabel>
                                              {nonStationaryGears.map(gear => <SelectItem key={gear} value={gear}>{gear}</SelectItem>)}
                                          </SelectGroup>
                                      </SelectContent>
                                  </Select>
                                  <FormMessage />
                              </FormItem>
                          )}
                      />
                    </div>
                    <FormField control={form.control} name="specifications" render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t("Specifications")}</FormLabel>
                        <FormControl><Textarea placeholder="e.g., 100m length, 2-inch mesh size" {...field} /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>{t("Upload Gear/Vessel Photos")}</CardTitle>
                    <CardDescription>{t("Upload photos of your vessel or gear. Include a photo of the owner with the vessel/gear.")}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <input
                        type="file"
                        multiple
                        accept="image/*"
                        ref={fileInputRef}
                        onChange={handlePhotoUpload}
                        className="hidden"
                    />
                    <Button variant="outline" type="button" className="w-full" onClick={() => fileInputRef.current?.click()}>
                        <Upload className="mr-2 h-4 w-4"/> {t("Upload Files")}
                    </Button>
                    {photos.length > 0 && (
                        <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-2">
                            {photos.map((photo, index) => (
                                <div key={index} className="relative group">
                                    <Image
                                        src={URL.createObjectURL(photo)}
                                        alt={`preview ${index}`}
                                        width={150}
                                        height={150}
                                        className="w-full h-auto rounded-md object-cover aspect-square"
                                    />
                                    <Button
                                        variant="destructive"
                                        size="icon"
                                        type="button"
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
                </CardContent>
            </Card>

            <div className="flex justify-between gap-2">
                 <Button type="button" variant="outline" size="lg" onClick={onBack}>
                    <ArrowLeft className="mr-2 h-4 w-4"/> {t("Back")}
                </Button>
                <Button type="submit" size="lg" disabled={isSubmitting}>
                    {isSubmitting ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                        <FileCheck2 className="mr-2 h-4 w-4"/>
                    )}
                    {t("Submit Registration")}
                </Button>
            </div>
          </form>
        </Form>
        <DialogContent className="sm:max-w-md">
            <DialogHeader>
                <DialogTitle>Registration Summary</DialogTitle>
                <DialogDescription>
                    Please review your registration details before submitting.
                </DialogDescription>
            </DialogHeader>
            <ScrollArea className="max-h-[60vh]">
            <div className="space-y-4 p-1">
                <h3 className="font-semibold">Owner Information</h3>
                <p><strong>{t("Full Name")}:</strong> {formValues.ownerName}</p>
                <p><strong>{t("Email Address")}:</strong> {formValues.email}</p>
                <p><strong>{t("Contact Number")}:</strong> {formValues.contact}</p>
                <p><strong>{t("Address")}:</strong> {formValues.address}</p>
                <p><strong>{t("FishR No.")}:</strong> {formValues.fishrNo || 'N/A'}</p>

                <h3 className="font-semibold mt-4">{registrationType === 'vessel' ? "Vessel" : "Gear"} Details</h3>
                {registrationType === 'vessel' ? (
                    <>
                        <p><strong>{t("Registration Type")}:</strong> {t("Vessel")}</p>
                        <p><strong>{t("Vessel ID")}:</strong> {formValues.vesselId}</p>
                        <p><strong>{t("Vessel Name")}:</strong> {formValues.vesselName}</p>
                        <p><strong>{t("Vessel Type")}:</strong> {formValues.vesselType}</p>
                        <p><strong>{t("Horse Power")}:</strong> {formValues.horsePower}</p>
                        <p><strong>{t("Engine Make")}:</strong> {formValues.engineMake}</p>
                        <p><strong>{t("Engine Serial No.")}:</strong> {formValues.engineSerialNumber}</p>
                        <p><strong>{t("Gross Tonnage")}:</strong> {formValues.grossTonnage}</p>
                        <p><strong>{t("Length")}:</strong> {formValues.length}</p>
                        <p><strong>{t("Breadth")}:</strong> {formValues.breadth}</p>
                        <p><strong>{t("Depth")}:</strong> {formValues.depth}</p>
                        <p><strong>Place Built:</strong> {formValues.placeBuilt}</p>
                        <p><strong>Material Used:</strong> {formValues.materialUsed}</p>
                        <p><strong>Home Port:</strong> {formValues.homePort}</p>
                        <p><strong>MFVR No.:</strong> {formValues.mfvrNo}</p>
                        <p><strong>SSENS No.:</strong> {formValues.ssensNo}</p>
                        <p><strong>MG Clearance No.:</strong> {formValues.mgClearanceNo}</p>
                    </>
                ) : (
                    <>
                        <p><strong>{t("Registration Type")}:</strong> {t("Fishing Gear")}</p>
                        <p><strong>{t("Gear ID")}:</strong> {formValues.gearId}</p>
                        <p><strong>{t("Gear Type")}:</strong> {formValues.gearType}</p>
                        <p><strong>{t("Specifications")}:</strong> {formValues.specifications}</p>
                    </>
                )}
                 <div>
                    <strong>{t("Uploaded Photos")}:</strong>
                    {photos.length > 0 ? (
                        <ul className="list-disc pl-5 mt-2">
                        {photos.map((photo, index) => (
                            <li key={index}>{photo.name}</li>
                        ))}
                        </ul>
                    ) : (
                        <p>{t("No photos uploaded.")}</p>
                    )}
                </div>
            </div>
            </ScrollArea>
            <DialogFooter className="sm:justify-end gap-2">
                <Button type="button" variant="secondary" onClick={() => setIsSummaryOpen(false)}>
                    Cancel
                </Button>
                <Button type="button" onClick={form.handleSubmit(onSubmit)} disabled={isSubmitting}>
                    {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Confirm
                </Button>
            </DialogFooter>
        </DialogContent>
      </div>
    </Dialog>
  );
}
