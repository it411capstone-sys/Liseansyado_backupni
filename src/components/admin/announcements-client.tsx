'use client';

import { useState, useEffect, useMemo } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useToast } from '@/hooks/use-toast';
import { collection, onSnapshot, query } from 'firebase/firestore';
import { db, app } from '../../lib/firebase';
import { Fisherfolk } from '@/lib/types'; 
import { getAuth, signInAnonymously } from 'firebase/auth';
import { Loader2, Send, Search } from 'lucide-react';
import { Separator } from '../ui/separator';

import { getFunctions, httpsCallable } from 'firebase/functions';

export function AnnouncementsClient() {
    const { toast } = useToast(); 

    const [message, setMessage] = useState('');
    const [fisherfolk, setFisherfolk] = useState<Fisherfolk[]>([]);
    const [selectedFisherfolk, setSelectedFisherfolk] = useState<Record<string, boolean>>({});
    const [searchTerm, setSearchTerm] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [isAuthReady, setIsAuthReady] = useState(false); 

    // Auth Initialization and Check
    useEffect(() => {
        const auth = getAuth(app);
        
        const unsubscribe = auth.onAuthStateChanged(user => {
            if (user) {
                setIsAuthReady(true);
            } else {
                signInAnonymously(auth)
                    .then(() => setIsAuthReady(true))
                    .catch((error) => {
                        console.error("Anonymous sign-in failed:", error);
                        toast({ variant: 'destructive', title: 'Authentication Failed', description: 'Could not sign in for announcements.' });
                    });
            }
        });

        return () => unsubscribe();
    }, [toast]);

    // Fetch fisherfolk data on mount
    useEffect(() => {
        const q = query(collection(db, "fisherfolk"));
        const unsubscribe = onSnapshot(q, (snapshot) => {
            const folks: Fisherfolk[] = [];
            snapshot.forEach(doc => {
                folks.push({ uid: doc.id, ...doc.data() } as Fisherfolk);
            });
            setFisherfolk(folks);
        });
        return () => unsubscribe();
    }, []);

    // Select/Deselect all visible fisherfolk
    const handleSelectAll = (checked: boolean) => {
        const newSelection: Record<string, boolean> = {};
        if (checked) {
            filteredFisherfolk.forEach(f => {
                if (f.contact) newSelection[f.uid] = true;
            });
        }
        setSelectedFisherfolk(newSelection);
    };

    // Toggle individual fisherfolk selection
    const handleSelectFisherfolk = (uid: string, checked: boolean) => {
        setSelectedFisherfolk(prev => ({
            ...prev,
            [uid]: checked
        }));
    };

    // Filter fisherfolk based on search term and require a contact number
    const filteredFisherfolk = useMemo(() => {
        return fisherfolk.filter(f =>
            f.displayName.toLowerCase().includes(searchTerm.toLowerCase()) && f.contact
        );
    }, [fisherfolk, searchTerm]);

    const selectedCount = Object.values(selectedFisherfolk).filter(Boolean).length;
    const isAllSelected = filteredFisherfolk.length > 0 && selectedCount === filteredFisherfolk.length;

    const handleSendAnnouncement = async () => {
        if (!message) {
            toast({ variant: 'destructive', title: 'Message is empty', description: 'Please write a message to send.' });
            return;
        }

        if (!isAuthReady) {
             toast({ variant: 'destructive', title: 'Preparing', description: 'Please wait for authentication to complete.' });
             return;
        }
        
        setIsLoading(true);

        const functions = getFunctions(db.app);
        const sendSmsMessage = httpsCallable(functions, 'sendIprogTechSMS'); 

        const selectedRecipients = fisherfolk.filter(f => selectedFisherfolk[f.uid]);

        const promises = selectedRecipients.map(recipient => {
            const rawPhoneNumber = recipient.contact;
            let cleanedPhoneNumber = rawPhoneNumber ? rawPhoneNumber.replace(/\D/g, '') : '';
            
            if (!cleanedPhoneNumber || cleanedPhoneNumber.length < 10) {
                return Promise.reject(new Error(`Invalid/Missing contact for ${recipient.displayName}`));
            }

            if (cleanedPhoneNumber.startsWith('09') && cleanedPhoneNumber.length === 11) {
                cleanedPhoneNumber = '63' + cleanedPhoneNumber.substring(1); 
            }
            else if (cleanedPhoneNumber.startsWith('9') && cleanedPhoneNumber.length === 10) {
                cleanedPhoneNumber = '63' + cleanedPhoneNumber;
            }
            
            if (cleanedPhoneNumber.length !== 12 || !cleanedPhoneNumber.startsWith('63')) {
                return Promise.reject(new Error(`Formatted number is invalid: ${cleanedPhoneNumber} for ${recipient.displayName}`));
            }
            
            return sendSmsMessage({ 
                message: message, 
                phoneNumber: cleanedPhoneNumber 
            });
        });

        const results = await Promise.allSettled(promises);

        setIsLoading(false);

        const successfulSends = results.filter(r => r.status === 'fulfilled').length;
        const failedSends = results.filter(r => r.status === 'rejected').length;

        if (successfulSends > 0) {
            toast({
                title: 'Announcements Sent',
                description: `${successfulSends} of ${selectedRecipients.length} messages were sent successfully.`,
            });
        }
        
        if (failedSends > 0) {
            toast({
                variant: 'destructive',
                title: 'Some Messages Failed',
                description: `${failedSends} messages failed to send. Check the console for details on which users failed.`,
            });
            console.error("Failed SMS results:", results.filter(r => r.status === 'rejected'));
        }

        setMessage('');
        setSelectedFisherfolk({});
    };


    return (
        <div className="grid md:grid-cols-2 gap-6 p-4">
            <Card>
                <CardHeader>
                    <CardTitle>Compose Announcement</CardTitle>
                    <CardDescription>Write your message and it will be sent via SMS to the selected recipients.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                    <div className="grid w-full gap-1.5">
                        <Label htmlFor="message">Message</Label>
                        <Textarea 
                            placeholder="Type your announcement here (max 160 characters)..." 
                            id="message" 
                            value={message}
                            onChange={(e) => setMessage(e.target.value)}
                            maxLength={160}
                            className="min-h-[150px]"
                        />
                        <p className="text-sm text-muted-foreground text-right">
                            {message.length} / 160 characters
                        </p>
                    </div>
                    <Button 
                        onClick={handleSendAnnouncement} 
                        disabled={isLoading || selectedCount === 0 || !message || !isAuthReady} 
                        className="w-full"
                    >
                        {isLoading || !isAuthReady ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
                        {isAuthReady ? `Send to ${selectedCount} ${selectedCount === 1 ? 'Recipient' : 'Recipients'}` : 'Initializing...'}
                    </Button>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>Select Recipients</CardTitle>
                    <CardDescription>Choose which fisherfolk will receive the announcement.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="relative">
                        <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                        <Input 
                            placeholder="Search for a fisherfolk..."
                            className="pl-8"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                        />
                    </div>
                    <Separator />
                    <div className="flex items-center space-x-2 p-2">
                        <Checkbox 
                            id="select-all" 
                            checked={isAllSelected}
                            onCheckedChange={handleSelectAll}
                        />
                        <Label htmlFor="select-all" className="font-semibold cursor-pointer">
                            Select All ({selectedCount} / {filteredFisherfolk.length})
                        </Label>
                    </div>
                    <Separator />
                    <ScrollArea className="h-[300px] border rounded-md">
                        <div className="space-y-1 p-2">
                            {filteredFisherfolk.map(f => (
                                <div key={f.uid} className="flex items-start space-x-2 rounded-md p-2 hover:bg-muted/50 transition-colors">
                                    <Checkbox 
                                        id={f.uid} 
                                        checked={!!selectedFisherfolk[f.uid]}
                                        onCheckedChange={(checked) => handleSelectFisherfolk(f.uid, !!checked)}
                                        className="mt-1"
                                    />
                                    <div className="grid gap-0.5 leading-tight flex-1">
                                        <Label htmlFor={f.uid} className="cursor-pointer font-medium text-base">
                                            {f.displayName}
                                        </Label>
                                        <p className="text-xs text-muted-foreground">{f.contact}</p>
                                    </div>
                                </div>
                            ))}
                            {filteredFisherfolk.length === 0 && (
                                <p className="text-center text-sm text-muted-foreground py-4">
                                    No fisherfolk found with contact numbers matching "{searchTerm}".
                                </p>
                            )}
                        </div>
                    </ScrollArea>
                </CardContent>
            </Card>
        </div>
    );
}