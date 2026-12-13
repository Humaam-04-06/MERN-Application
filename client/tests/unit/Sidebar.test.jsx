import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import {
  DesktopSidebar,
  MobileSidebar,
  Sidebar,
  SidebarBody,
  SidebarLink,
  SidebarProvider,
  useSidebar,
} from '../../src/components/ui/sidebar.tsx';

function Probe() {
  const { open, animate } = useSidebar();
  return <span data-testid="sidebar-state">{`${open}:${animate}`}</span>;
}

describe('Aceternity Sidebar (unit)', () => {
  it('exposes useSidebar context and expands DesktopSidebar on hover while supporting SidebarLink', () => {
    const signOutSpy = vi.fn();
    const { container } = render(
      <MemoryRouter>
        <Sidebar>
          <Probe />
          <SidebarBody>
            <SidebarLink
              link={{
                label: 'Dashboard',
                href: '/dashboard',
                icon: <span aria-hidden="true">D</span>,
              }}
            />
            <SidebarLink
              link={{
                label: 'Sign out',
                href: '#',
                icon: <span aria-hidden="true">L</span>,
                onClick: signOutSpy,
              }}
            />
          </SidebarBody>
        </Sidebar>
      </MemoryRouter>
    );

    expect(screen.getByTestId('sidebar-state')).toHaveTextContent('false:true');
    const desktop = container.querySelector('.md\\:flex');
    expect(desktop).toBeTruthy();

    fireEvent.mouseEnter(desktop);
    expect(screen.getByTestId('sidebar-state')).toHaveTextContent('true:true');

    fireEvent.mouseLeave(desktop);
    expect(screen.getByTestId('sidebar-state')).toHaveTextContent('false:true');

    const links = screen.getAllByRole('link', { name: /dashboard/i });
    expect(links[0]).toHaveAttribute('href', '/dashboard');

    fireEvent.focus(desktop);
    expect(screen.getByTestId('sidebar-state')).toHaveTextContent('true:true');

    fireEvent.blur(desktop, { relatedTarget: document.body });
    expect(screen.getByTestId('sidebar-state')).toHaveTextContent('false:true');

    const signOutBtns = screen.getAllByRole('button', { name: /sign out/i });
    expect(signOutBtns[0]).toBeInTheDocument();
    fireEvent.click(signOutBtns[0]);
    expect(signOutSpy).toHaveBeenCalledTimes(1);
  });

  it('toggles MobileSidebar drawer open and closes cleanly via Close button or Escape key', () => {
    render(
      <MemoryRouter>
        <SidebarProvider>
          <MobileSidebar>
            <SidebarLink
              link={{
                label: 'Profile',
                href: '/profile',
                icon: <span aria-hidden="true">P</span>,
              }}
            />
          </MobileSidebar>
          <DesktopSidebar className="hidden" />
        </SidebarProvider>
      </MemoryRouter>
    );

    const openBtn = screen.getByRole('button', { name: /open account navigation/i });
    fireEvent.click(openBtn);
    const closeBtn = screen.getByRole('button', { name: /close account navigation/i });
    expect(closeBtn).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(openBtn).toHaveAttribute('aria-expanded', 'false');
  });
});
