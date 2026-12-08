import PosLayout from '@/layouts/pos-layout';
// Every page that uses AppLayout gets the POS sidebar + navbar.
export default ({ children }) => <PosLayout>{children}</PosLayout>;
