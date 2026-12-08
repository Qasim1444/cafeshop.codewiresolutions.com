import { Card, Page } from '@/components/pos/kit';
import { ChevronDown } from 'lucide-react';

const faqs = [
    [
        'How do I make a sale?',
        'Open POS Terminal, press Add on each product (or search by name / SKU), choose the payment method and press Charge. The receipt prints and the sale appears in All Orders.',
    ],
    [
        'How do I reprint a receipt?',
        'Go to Orders → All Orders and press the printer icon on the order. The eye icon shows the receipt on screen first.',
    ],
    [
        'How do I refund an item?',
        'In All Orders press the refund icon, choose how many of each item to return and give a reason. Returned items go back into stock and show under Returns.',
    ],
    [
        'How do I add products and photos?',
        'Products → Add Product. Fill in the name, price and stock and upload a photo — it is resized automatically so the POS stays fast.',
    ],
    [
        'How do I receive new stock?',
        'Use Purchases → New purchase. Saving it adds the quantities to stock and updates each product’s cost price. For damage or a stock-take, use Stock → Adjustments.',
    ],
    [
        'How do I change the logo on receipts?',
        'System Settings → Receipt → Receipt logo. Use the site logo, upload a different one, or print without a logo.',
    ],
    [
        'What does the cash register do?',
        'Open it with the cash in the drawer at the start of a shift. When you close it, count the cash; the system shows the expected amount and any difference.',
    ],
    [
        'Where is my data saved?',
        'Products, orders, expenses and settings are saved in this browser for now. Use the same computer and browser for the shop until the online database is connected.',
    ],
];

export default function Faq() {
    return (
        <Page title="FAQ" description="Quick answers for running the shop.">
            <Card className="divide-border max-w-3xl divide-y">
                {faqs.map(([q, a]) => (
                    <details key={q} className="group px-5 py-4">
                        <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">
                            {q}
                            <ChevronDown className="text-muted-foreground size-4 shrink-0 transition group-open:rotate-180" />
                        </summary>
                        <p className="text-muted-foreground mt-2 text-sm leading-relaxed">{a}</p>
                    </details>
                ))}
            </Card>
        </Page>
    );
}
