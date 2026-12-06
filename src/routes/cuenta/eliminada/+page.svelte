<script lang="ts">
  import AuthCard from '$lib/components/AuthCard.svelte';
  import { DELETION_GRACE_DAYS } from '$lib/account-deletion';
  import { formatDate } from '$lib/format';

  let { data } = $props();
</script>

<svelte:head>
  <title>Cuenta eliminada · Takumi Launcher</title>
</svelte:head>

<AuthCard title="Tu cuenta se va a eliminar" subtitle="Se ha cerrado tu sesión en la web y en todos los launchers.">
  <div class="stack">
    <p>
      Se borrará definitivamente
      {#if data.deadline}el <strong>{formatDate(data.deadline)}</strong>{:else}dentro de {DELETION_GRACE_DAYS} días{/if}.
    </p>
    <p class="muted">
      ¿Te has equivocado? Hasta esa fecha el soporte técnico puede recuperarla:
      {#if data.supportEmail}
        escribe a <a href="mailto:{data.supportEmail}">{data.supportEmail}</a> desde el correo de tu cuenta.
      {:else}
        contacta con el soporte técnico de Takumi desde el correo de tu cuenta.
      {/if}
    </p>
    <a class="btn" href="/">Volver al inicio</a>
  </div>
</AuthCard>
