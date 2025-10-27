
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
import { collection, onSnapshot, query, addDoc, orderBy } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { Fisherfolk } from '@/lib/types';
import { Loader2, Send, Search, Mail, History } from 'lucide-react';
import { Separator } from '../ui/separator';
import { formatDistanceToNow } from 'date-fns';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '../ui/dialog';

interface Announcement {
    id: string;
    subject: string;
    message: string;
    recipientCount: number;
    sentAt: string;
    recipients: string[];
}

export function AnnouncementsClient() {
    const { toast } = useToast(); 

    const [subject, setSubject] = useState('');
    const [message, setMessage] = useState('');
    const [fisherfolk, setFisherfolk] = useState<Fisherfolk[]>([]);
    const [selectedFisherfolk, setSelectedFisherfolk] = useState<Record<string, boolean>>({});
    const [searchTerm, setSearchTerm] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [sentAnnouncements, setSentAnnouncements] = useState<Announcement[]>([]);
    const [viewingRecipients, setViewingRecipients] = useState<string[] | null>(null);

    useEffect(() => {
        const qFisherfolk = query(collection(db, "fisherfolk"));
        const unsubFisherfolk = onSnapshot(qFisherfolk, (snapshot) => {
            const folks: Fisherfolk[] = [];
            snapshot.forEach(doc => {
                folks.push({ uid: doc.id, ...doc.data() } as Fisherfolk);
            });
            setFisherfolk(folks);
        });

        const qAnnouncements = query(collection(db, "announcements"), orderBy("sentAt", "desc"));
        const unsubAnnouncements = onSnapshot(qAnnouncements, (snapshot) => {
            const announcements: Announcement[] = [];
            snapshot.forEach(doc => {
                announcements.push({ id: doc.id, ...doc.data() } as Announcement);
            });
            setSentAnnouncements(announcements);
        });

        return () => {
            unsubFisherfolk();
            unsubAnnouncements();
        };
    }, []);

    const filteredFisherfolk = useMemo(() => {
        return fisherfolk.filter(f =>
            f.displayName.toLowerCase().includes(searchTerm.toLowerCase()) && f.email
        );
    }, [fisherfolk, searchTerm]);
    
    const selectedCount = Object.values(selectedFisherfolk).filter(Boolean).length;
    const isAllSelected = filteredFisherfolk.length > 0 && selectedCount === filteredFisherfolk.length;

    const handleSelectAll = (checked: boolean) => {
        const newSelection: Record<string, boolean> = {};
        if (checked) {
            filteredFisherfolk.forEach(f => {
                if (f.email) newSelection[f.uid] = true;
            });
        }
        setSelectedFisherfolk(newSelection);
    };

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
            const sentAt = new Date().toISOString();

            // 1. Queue the email to be sent by the extension
            await addDoc(collection(db, "mail"), {
                to: recipients,
                message: {
                  subject: subject,
                  html: message.replace(/\n/g, '<br>'),
                },
            });

            // 2. Save a record of the announcement for history
            await addDoc(collection(db, "announcements"), {
                subject: subject,
                message: message,
                recipientCount: recipients.length,
                recipients: recipients,
                sentAt: sentAt,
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
        <Dialog onOpenChange={(isOpen) => { if (!isOpen) setViewingRecipients(null); }}>
            <div className="space-y-6 p-4">
                <div className="grid md:grid-cols-2 gap-6">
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

                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <History className="h-5 w-5"/>
                            Sent Announcements
                        </CardTitle>
                        <CardDescription>A log of all previously sent announcements.</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <ScrollArea className="h-[400px] border rounded-md p-2">
                            {sentAnnouncements.length > 0 ? (
                                <div className="space-y-4">
                                    {sentAnnouncements.map((ann) => (
                                        <div key={ann.id} className="p-4 rounded-lg border">
                                            <div className="flex justify-between items-start">
                                                <div className="space-y-1">
                                                    <p className="font-semibold">{ann.subject}</p>
                                                    <DialogTrigger asChild>
                                                        <Button
                                                            variant="link"
                                                            className="text-xs text-muted-foreground h-auto p-0"
                                                            onClick={() => setViewingRecipients(ann.recipients)}
                                                        >
                                                            Sent to {ann.recipientCount} recipients
                                                        </Button>
                                                    </DialogTrigger>
                                                    <span className="text-xs text-muted-foreground"> • {formatDistanceToNow(new Date(ann.sentAt), { addSuffix: true })}</span>
                                                </div>
                                            </div>
                                            <Separator className="my-3"/>
                                            <p className="text-sm text-muted-foreground whitespace-pre-wrap">{ann.message}</p>
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <div className="flex items-center justify-center h-full">
                                    <p className="text-muted-foreground">No announcements sent yet.</p>
                                </div>
                            )}
                        </ScrollArea>
                    </CardContent>
                </Card>
            </div>
            {viewingRecipients && (
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Recipients ({viewingRecipients.length})</DialogTitle>
                        <DialogDescription>
                            This announcement was sent to the following email addresses.
                        </DialogDescription>
                    </DialogHeader>
                    <ScrollArea className="max-h-[60vh] mt-4 border rounded-md">
                        <div className="p-4 space-y-2">
                            {viewingRecipients.map((email, index) => (
                                <p key={index} className="text-sm">{email}</p>
                            ))}
                        </div>
                    </ScrollArea>
                </DialogContent>
            )}
        </Dialog>
    );
}
