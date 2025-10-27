
'use client';

import { FeedbacksClient } from '@/components/admin/feedbacks-client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useTranslation } from '@/contexts/language-context';
import { ContactMessagesClient } from '@/components/admin/contact-messages-client';
import { AnnouncementsClient } from '@/components/admin/announcements-client';

export default function AdminFeedbacksPage() {
  const { t } = useTranslation();

  return (
    <div className="flex-1 space-y-4 p-4 md:p-8 pt-6">
        <Tabs defaultValue="feedbacks">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-4">
                <div>
                    <h2 className="text-3xl font-bold tracking-tight">Messages</h2>
                    <p className="text-muted-foreground">Review feedback, send announcements, and manage user queries.</p>
                </div>
                <TabsList className="grid w-full sm:w-auto sm:inline-flex grid-cols-3">
                    <TabsTrigger value="feedbacks">Feedbacks</TabsTrigger>
                    <TabsTrigger value="queries">Queries</TabsTrigger>
                    <TabsTrigger value="announcements">Announcements</TabsTrigger>
                </TabsList>
            </div>
            <TabsContent value="feedbacks">
                <FeedbacksClient />
            </TabsContent>
            <TabsContent value="queries">
                <ContactMessagesClient />
            </TabsContent>
            <TabsContent value="announcements">
                <AnnouncementsClient />
            </TabsContent>
        </Tabs>
    </div>
  );
}
