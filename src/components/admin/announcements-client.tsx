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
import { collection, onSnapshot, query, addDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { Fisherfolk } from '@/lib/types';
import { Loader2, Send, Search, Mail } from 'lucide-react';
import { Separator } from '../ui/separator';

export function AnnouncementsClient() {
    const { toast } = useToast(); 

    const [subject, setSubject] = useState('');
    const [message, setMessage] = useState('');
    const [fisherfolk, setFisherfolk] = useState<Fisherfolk[]>([]);
    const [selectedFisherfolk, setSelectedFisherfolk] = useState<Record<string, boolean>>({});
    const [searchTerm, setSearchTerm] = useState('');
    const [isLoading, setIsLoading] = useState(false);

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

    // Filter fisherfolk based on search term and require an email
    const filteredFisherfolk = useMemo(() => {
        return fisherfolk.filter(f =>
            f.displayName.toLowerCase().includes(searchTerm.toLowerCase()) && f.email
        );
    }, [fisherfolk, searchTerm]);
    
    const selectedCount = Object.values(selectedFisherfolk).filter(Boolean).length;
    const isAllSelected = filteredFisherfolk.length > 0 && selectedCount === filteredFisherfolk.length;

    // Select/Deselect all visible fisherfolk
    const handleSelectAll = (checked: boolean) => {
        const newSelection: Record<string, boolean> = {};
        if (checked) {
            filteredFisherfolk.forEach(f => {
                if (f.email) newSelection[f.uid] = true;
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

    const handleSendAnnouncement = async () => {
        if (!subject || !message) {
            toast({ variant: 'destructive', title: 'Missing fields', description: 'Please provide a subject and a message.' });
            return;
        }

        const recipients = fisherfolk.filter(f => selectedFisherfolk[f.uid] && f.email).map(f => f.email);
        
        if (recipients.length === 0) {
            toast({ variant: 'destructive', title: 'No Recipients', description: 'Please select at least one recipient with an email address.' });
            return;
        }
        
        setIsLoading(true);

        try {
            await addDoc(collection(db, "mail"), {
                to: recipients,
                message: {
                  subject: subject,
                  html: message.replace(/\n/g, '<br>'),
                },
            });

            toast({
                title: 'Announcement Queued',
                description: `Your email to ${recipients.length} recipient(s) has been queued for sending.`,
            });
            
            setMessage('');
            setSubject('');
            setSelectedFisherfolk({});

        } catch (error) {
             console.error("Error queueing email:", error);
             toast({
                variant: 'destructive',
                title: 'Failed to Send',
                description: 'Could not queue the email for sending. Please check Firestore permissions.',
            });
        } finally {
            setIsLoading(false);
        }
    };


    return (
        <div className="grid md:grid-cols-2 gap-6 p-4">
            <Card>
                <CardHeader>
                    <CardTitle>Compose Announcement</CardTitle>
                    <CardDescription>Write your message and it will be sent via email to the selected recipients.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                    <div className="grid w-full gap-1.5">
                        <Label htmlFor="subject">Subject</Label>
                        <Input
                           id="subject"
                           placeholder="Enter the email subject..."
                           value={subject}
                           onChange={(e) => setSubject(e.target.value)}
                        />
                    </div>
                    <div className="grid w-full gap-1.5">
                        <Label htmlFor="message">Message</Label>
                        <Textarea 
                            placeholder="Type your announcement here..." 
                            id="message" 
                            value={message}
                            onChange={(e) => setMessage(e.target.value)}
                            className="min-h-[150px]"
                        />
                    </div>
                    <Button 
                        onClick={handleSendAnnouncement} 
                        disabled={isLoading || selectedCount === 0 || !message || !subject} 
                        className="w-full"
                    >
                        {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Mail className="mr-2 h-4 w-4" />}
                        {`Send to ${selectedCount} ${selectedCount === 1 ? 'Recipient' : 'Recipients'}`}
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
                                        <p className="text-xs text-muted-foreground">{f.email}</p>
                                    </div>
                                </div>
                            ))}
                            {filteredFisherfolk.length === 0 && (
                                <p className="text-center text-sm text-muted-foreground py-4">
                                    No fisherfolk found with emails matching "{searchTerm}".
                                </p>
                            )}
                        </div>
                    </ScrollArea>
                </CardContent>
            </Card>
        </div>
    );
}
