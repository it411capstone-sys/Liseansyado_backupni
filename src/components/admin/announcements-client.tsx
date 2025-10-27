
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
import { db } from '@/lib/firebase';
import { Fisherfolk } from '@/lib/types';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { Loader2, Send, Search } from 'lucide-react';
import { Separator } from '../ui/separator';

export function AnnouncementsClient() {
    const { toast } = useToast();
    const [message, setMessage] = useState('');
    const [fisherfolk, setFisherfolk] = useState<Fisherfolk[]>([]);
    const [selectedFisherfolk, setSelectedFisherfolk] = useState<Record<string, boolean>>({});
    const [searchTerm, setSearchTerm] = useState('');
    const [isLoading, setIsLoading] = useState(false);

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

    const handleSelectAll = (checked: boolean) => {
        const newSelection: Record<string, boolean> = {};
        if (checked) {
            filteredFisherfolk.forEach(f => {
                if (f.contact) newSelection[f.uid] = true;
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
        if (selectedCount === 0) {
            toast({ variant: 'destructive', title: 'No recipients selected', description: 'Please select at least one recipient.' });
            return;
        }

        setIsLoading(true);

        const functions = getFunctions();
        const sendSmsMessage = httpsCallable(functions, 'sendIprogTechSMS');

        const recipients = fisherfolk.filter(f => selectedFisherfolk[f.uid]);
        const promises = recipients.map(recipient => {
            return sendSmsMessage({ message, phoneNumber: recipient.contact });
        });

        const results = await Promise.allSettled(promises);

        setIsLoading(false);

        const successfulSends = results.filter(r => r.status === 'fulfilled').length;
        const failedSends = results.filter(r => r.status === 'rejected').length;

        if (successfulSends > 0) {
            toast({
                title: 'Announcements Sent',
                description: `${successfulSends} of ${recipients.length} messages were sent successfully.`,
            });
        }
        
        if (failedSends > 0) {
            toast({
                variant: 'destructive',
                title: 'Some Messages Failed',
                description: `${failedSends} messages failed to send. Check the function logs for details.`,
            });
            console.error("Failed SMS results:", results.filter(r => r.status === 'rejected'));
        }

        setMessage('');
        setSelectedFisherfolk({});
    };

    return (
        <div className="grid md:grid-cols-2 gap-6">
            <Card>
                <CardHeader>
                    <CardTitle>Compose Announcement</CardTitle>
                    <CardDescription>Write your message and it will be sent via SMS to the selected recipients.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="grid w-full gap-1.5">
                        <Label htmlFor="message">Message</Label>
                        <Textarea 
                            placeholder="Type your announcement here..." 
                            id="message" 
                            value={message}
                            onChange={(e) => setMessage(e.target.value)}
                            maxLength={160}
                        />
                        <p className="text-sm text-muted-foreground">
                            {message.length} / 160 characters
                        </p>
                    </div>
                    <Button onClick={handleSendAnnouncement} disabled={isLoading || selectedCount === 0 || !message}>
                        {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
                        Send to {selectedCount} {selectedCount === 1 ? 'Recipient' : 'Recipients'}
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
                    <div className="flex items-center space-x-2 p-2 border-b">
                        <Checkbox 
                            id="select-all" 
                            checked={isAllSelected}
                            onCheckedChange={handleSelectAll}
                        />
                        <Label htmlFor="select-all" className="font-semibold">
                            Select All ({selectedCount} / {filteredFisherfolk.length})
                        </Label>
                    </div>
                    <ScrollArea className="h-72">
                        <div className="space-y-1 p-2">
                        {filteredFisherfolk.map(f => (
                            <div key={f.uid} className="flex items-center space-x-2 rounded-md p-2 hover:bg-muted">
                                <Checkbox 
                                    id={f.uid} 
                                    checked={!!selectedFisherfolk[f.uid]}
                                    onCheckedChange={(checked) => handleSelectFisherfolk(f.uid, !!checked)}
                                />
                                <div className="grid gap-1.5 leading-none">
                                    <Label htmlFor={f.uid} className="cursor-pointer">
                                        {f.displayName}
                                    </Label>
                                    <p className="text-xs text-muted-foreground">{f.contact}</p>
                                </div>
                            </div>
                        ))}
                        </div>
                    </ScrollArea>
                </CardContent>
            </Card>
        </div>
    );
}
