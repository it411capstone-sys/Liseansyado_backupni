'use client';

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PlusCircle, Ship, MapPin, Calendar, MoreHorizontal, UserPlus, Edit, Trash2, Loader2, ArrowLeft } from "lucide-react";
import { useTranslation } from "@/contexts/language-context";
import { useState, useEffect } from "react";
import { collection, onSnapshot, addDoc, doc, updateDoc, deleteDoc, query, orderBy } from "firebase/firestore";
import { db, auth } from "@/lib/firebase";
import { CaravanEvent, AuditLogAction, Fisherfolk } from "@/lib/types";
import { useToast } from "@/hooks/use-toast";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar as CalendarIcon } from 'lucide-react';
import { Calendar as CalendarComponent } from '@/components/ui/calendar';
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/use-auth";
import { createUserWithEmailAndPassword } from "firebase/auth";
import { setDoc } from "firebase/firestore";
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

function CreateCaravanDialog({ onCaravanCreated }: { onCaravanCreated: () => void }) {
    const { t } = useTranslation();
    const { toast } = useToast();
    const { user, userData } = useAuth();
    const [eventName, setEventName] = useState('');
    const [location, setLocation] = useState('');
    const [date, setDate] = useState<Date | undefined>(new Date());
    const [isLoading, setIsLoading] = useState(false);
    const [isOpen, setIsOpen] = useState(false);

    const handleCreate = async () => {
        if (!eventName || !location || !date) {
            toast({ variant: 'destructive', title: 'Missing fields' });
            return;
        }
        if (!user || !userData) return;

        setIsLoading(true);
        try {
            const docRef = await addDoc(collection(db, "caravanEvents"), {
                name: eventName,
                location: location,
                date: format(date, 'yyyy-MM-dd'),
                attendees: [],
            });
            await createAuditLog(user.uid, userData.displayName, 'ADMIN_CARAVAN_EVENT_CREATED', docRef.id, { name: eventName, location, date });
            toast({ title: 'Caravan Event Created' });
            setEventName('');
            setLocation('');
            setDate(new Date());
            onCaravanCreated();
            setIsOpen(false);
        } catch (error) {
            toast({ variant: 'destructive', title: 'Error creating event' });
        } finally {
            setIsLoading(false);
        }
    };
    
    return (
        <Dialog open={isOpen} onOpenChange={setIsOpen}>
            <DialogTrigger asChild>
                <Button>
                    <PlusCircle className="mr-2 h-4 w-4"/> Create Caravan Event
                </Button>
            </DialogTrigger>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Create New Caravan Event</DialogTitle>
                </DialogHeader>
                <div className="space-y-4 py-4">
                    <div className="space-y-2">
                        <Label htmlFor="event-name">Event Name</Label>
                        <Input id="event-name" value={eventName} onChange={e => setEventName(e.target.value)} placeholder="e.g., Brgy. San Pedro Outreach"/>
                    </div>
                     <div className="space-y-2">
                        <Label htmlFor="location">Location</Label>
                        <Input id="location" value={location} onChange={e => setLocation(e.target.value)} placeholder="e.g., San Pedro Gymnasium"/>
                    </div>
                    <div className="space-y-2">
                        <Label>Date</Label>
                         <Popover>
                            <PopoverTrigger asChild>
                                <Button
                                variant={"outline"}
                                className={cn(
                                    "w-full justify-start text-left font-normal",
                                    !date && "text-muted-foreground"
                                )}
                                >
                                <CalendarIcon className="mr-2 h-4 w-4" />
                                {date ? format(date, "PPP") : <span>Pick a date</span>}
                                </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-auto p-0">
                                <CalendarComponent
                                mode="single"
                                selected={date}
                                onSelect={setDate}
                                initialFocus
                                />
                            </PopoverContent>
                        </Popover>
                    </div>
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={() => setIsOpen(false)}>Cancel</Button>
                    <Button onClick={handleCreate} disabled={isLoading}>
                        {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin"/>}
                        Create Event
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}

function OnSiteRegistrationDialog({ caravanEvent, onUserRegistered }: { caravanEvent: CaravanEvent, onUserRegistered: (uid: string) => void }) {
    const { t } = useTranslation();
    const { toast } = useToast();
    const { user: adminUser, userData: adminUserData } = useAuth();

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [firstName, setFirstName] = useState('');
    const [lastName, setLastName] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [isOpen, setIsOpen] = useState(false);
    const [step, setStep] = useState(1);
    const [registeredUser, setRegisteredUser] = useState<Fisherfolk | null>(null);

    const handleRegister = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsLoading(true);

        try {
            const userCredential = await createUserWithEmailAndPassword(auth, email, password);
            const newUser = userCredential.user;
            const displayName = `${firstName} ${lastName}`;

            const newFisherfolk: Fisherfolk = {
              uid: newUser.uid,
              firstName: firstName,
              lastName: lastName,
              displayName: displayName,
              email: email,
              lastActivity: new Date().toISOString(),
              isVerified: true, // Auto-verified for caravan
              address: caravanEvent.location, // Default to event location
            };

            await setDoc(doc(db, "fisherfolk", newUser.uid), newFisherfolk);
            
            if (adminUser && adminUserData) {
                await createAuditLog(adminUser.uid, adminUserData.displayName, 'USER_CREATED', newUser.uid, {role: 'fisherfolk', caravan: caravanEvent.id});
            }

            const eventRef = doc(db, "caravanEvents", caravanEvent.id);
            await updateDoc(eventRef, {
                attendees: [...caravanEvent.attendees, newUser.uid],
            });
            
            toast({ title: "Fisherfolk Registered", description: `${displayName} can now log in.` });
            onUserRegistered(newUser.uid);
            setRegisteredUser(newFisherfolk);
            setStep(2);
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Registration Failed', description: error.message });
        } finally {
            setIsLoading(false);
        }
    };
    
    return (
        <Dialog open={isOpen} onOpenChange={setIsOpen}>
            <DialogTrigger asChild>
                <Button size="sm" variant="outline">
                    <UserPlus className="mr-2 h-4 w-4"/> On-site Registration
                </Button>
            </DialogTrigger>
            <DialogContent>
                {step === 1 && (
                     <form onSubmit={handleRegister}>
                        <DialogHeader>
                            <DialogTitle>New Fisherfolk Registration</DialogTitle>
                            <DialogDescription>For caravan event: {caravanEvent.name}</DialogDescription>
                        </DialogHeader>
                        <div className="space-y-4 py-4">
                             <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label htmlFor="first-name">First Name</Label>
                                    <Input id="first-name" required value={firstName} onChange={e => setFirstName(e.target.value)} />
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="last-name">Last Name</Label>
                                    <Input id="last-name" required value={lastName} onChange={e => setLastName(e.target.value)} />
                                </div>
                             </div>
                             <div className="space-y-2">
                                <Label htmlFor="email">Email</Label>
                                <Input id="email" type="email" required value={email} onChange={e => setEmail(e.target.value)} />
                            </div>
                             <div className="space-y-2">
                                <Label htmlFor="password">Password</Label>
                                <Input id="password" type="password" required value={password} onChange={e => setPassword(e.target.value)} />
                                <p className="text-xs text-muted-foreground">Min. 6 characters. Users should change this later.</p>
                            </div>
                        </div>
                        <DialogFooter>
                            <Button type="submit" disabled={isLoading}>
                                {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin"/>}
                                Register Fisherfolk
                            </Button>
                        </DialogFooter>
                    </form>
                )}
                {step === 2 && registeredUser && (
                     <div>
                        <DialogHeader>
                            <DialogTitle>Next Step: Register Asset</DialogTitle>
                            <DialogDescription>
                                {registeredUser.displayName} has been created. You can now register a vessel or gear for them.
                            </DialogDescription>
                        </DialogHeader>
                        <div className="py-4 text-center">
                            <Button asChild>
                                <Link href={`/fisherfolk/register?ownerId=${registeredUser.uid}`}>
                                    Register Vessel/Gear
                                </Link>
                            </Button>
                        </div>
                         <DialogFooter>
                             <Button variant="outline" onClick={() => setStep(1)}>
                                 <ArrowLeft className="mr-2 h-4 w-4"/> Register Another
                            </Button>
                        </DialogFooter>
                    </div>
                )}
            </DialogContent>
        </Dialog>
    );
}


export default function AdminCaravanPage() {
  const { t } = useTranslation();
  const { user, userData } = useAuth();
  const { toast } = useToast();
  const [events, setEvents] = useState<CaravanEvent[]>([]);
  const [selectedEvent, setSelectedEvent] = useState<CaravanEvent | null>(null);

  useEffect(() => {
    const q = query(collection(db, "caravanEvents"), orderBy("date", "desc"));
    const unsubscribe = onSnapshot(q, (snapshot) => {
        const eventsData: CaravanEvent[] = [];
        snapshot.forEach(doc => {
            eventsData.push({ id: doc.id, ...doc.data() } as CaravanEvent);
        });
        setEvents(eventsData);
    });
    return () => unsubscribe();
  }, []);
  
  const handleDelete = async (eventId: string) => {
      if (!user || !userData) return;
      try {
          await deleteDoc(doc(db, "caravanEvents", eventId));
          await createAuditLog(user.uid, userData.displayName, 'ADMIN_CARAVAN_EVENT_DELETED', eventId);
          toast({ title: "Event Deleted" });
      } catch (error) {
          toast({ variant: 'destructive', title: 'Error deleting event' });
      }
  }

  return (
    <div className="flex-1 space-y-4 p-4 md:p-8 pt-6">
        <div className="flex items-center justify-between">
            <div>
                <h2 className="text-3xl font-bold tracking-tight flex items-center gap-2">
                    <Ship className="h-8 w-8"/> Caravan Events
                </h2>
                <p className="text-muted-foreground">Manage on-site fisherfolk registration events.</p>
            </div>
            <CreateCaravanDialog onCaravanCreated={() => {}} />
        </div>
      
       <Card>
        <CardHeader>
          <CardTitle>{t("Event List")}</CardTitle>
          <CardDescription>{t("List of all upcoming and past caravan events.")}</CardDescription>
        </CardHeader>
        <CardContent>
            <div className="rounded-md border">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Event Name</TableHead>
                            <TableHead>Location</TableHead>
                            <TableHead>Date</TableHead>
                            <TableHead>Attendees</TableHead>
                            <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {events.map((event) => (
                            <TableRow key={event.id}>
                                <TableCell className="font-medium">{event.name}</TableCell>
                                <TableCell>{event.location}</TableCell>
                                <TableCell>{format(new Date(event.date), 'PP')}</TableCell>
                                <TableCell>{event.attendees.length}</TableCell>
                                <TableCell className="text-right">
                                    <div className="flex gap-2 justify-end">
                                        <OnSiteRegistrationDialog caravanEvent={event} onUserRegistered={() => {}} />
                                        <DropdownMenu>
                                            <DropdownMenuTrigger asChild>
                                                <Button size="icon" variant="ghost">
                                                    <MoreHorizontal className="h-4 w-4"/>
                                                </Button>
                                            </DropdownMenuTrigger>
                                            <DropdownMenuContent>
                                                <DropdownMenuItem disabled>
                                                    <Edit className="mr-2 h-4 w-4" /> Edit
                                                </DropdownMenuItem>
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
                                                            <AlertDialogDescription>This will permanently delete the event "{event.name}". This action cannot be undone.</AlertDialogDescription>
                                                        </AlertDialogHeader>
                                                        <AlertDialogFooter>
                                                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                                                            <AlertDialogAction onClick={() => handleDelete(event.id)}>Delete</AlertDialogAction>
                                                        </AlertDialogFooter>
                                                    </AlertDialogContent>
                                                </AlertDialog>
                                            </DropdownMenuContent>
                                        </DropdownMenu>
                                    </div>
                                </TableCell>
                            </TableRow>
                        ))}
                         {events.length === 0 && (
                            <TableRow>
                                <TableCell colSpan={5} className="h-24 text-center">
                                    No caravan events found. Create one to get started.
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
