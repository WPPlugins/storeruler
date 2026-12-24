<?php
namespace StoreSuit;
defined( 'ABSPATH' ) || exit;

/**
 * The upgrade from the plugin's earlier name (1.0.0). Before 1.0.0 StoreRuler had another name (NAME), and a store may still
 * run that plugin, under the old slug's folders. It holds the same StoreSuit code and loads first (WordPress loads the
 * active plugins in name order), so StoreRuler's main file finds STORESUIT_VERSION defined already and loads only this
 * class instead of a second copy of the same classes (a fatal error):
 * - activating StoreRuler stops with the message below, so it is never activated beside the old plugin;
 * - if both are active anyway (a plugin list copied or changed by hand), StoreRuler does nothing and the Plugins screen
 *   says which plugin to deactivate.
 * Nothing is removed: both keep the store's records under storesuit_ keys, so StoreRuler starts from them once the old
 * plugin is deactivated and StoreRuler is activated.
 * The text cannot come through I18n here: the class of that name is the old plugin's, whose catalog does not have it. The
 * catalog has it like any other text (I18n::TURKISH, i18n/de_DE.json, i18n/es_ES.json); TEXTS carries a copy of those
 * translations, and tests/i18n.php fails when the two differ.
 */
final class OldPlugin {
    /** The old plugin's name, as its users know it. */
    public const NAME = 'Merchuno'; // keep-old-name: the plugin this message asks to deactivate
    public const TEXT = '%1$s cannot run while the old %2$s plugin is active. Deactivate %2$s first; your data stays.';
    /** The catalog's translations of TEXT (siz, Sie, tú). */
    public const TEXTS = array(
        'tr' => 'Eski %2$s eklentisi etkinken %1$s çalışamaz. Önce %2$s eklentisini devre dışı bırakın; verileriniz yerinde kalır.',
        'de' => '%1$s kann nicht laufen, solange das alte Plugin %2$s aktiv ist. Deaktivieren Sie zuerst %2$s; Ihre Daten bleiben erhalten.',
        'es' => '%1$s no puede funcionar mientras el antiguo plugin %2$s esté activo. Desactiva primero %2$s; tus datos se conservan.',
    );

    /** The main file, while the old plugin is loaded: no activation, one notice on the Plugins screen. */
    public static function stop( string $file ): void {
        register_activation_hook( $file, array( self::class, 'refuse' ) );
        add_action( 'admin_notices', array( self::class, 'notice' ) );
    }

    /** The message in the language WordPress speaks to this person (as I18n::locale() decides). */
    public static function message( ?string $locale = null ): string {
        $locale = strtolower( substr( $locale ?? ( function_exists( 'determine_locale' ) ? determine_locale() : get_locale() ), 0, 2 ) );
        return sprintf( self::TEXTS[ $locale ] ?? self::TEXT, 'StoreRuler', self::NAME );
    }

    /** StoreRuler's activation hook while the old plugin is active: WordPress shows the message and leaves StoreRuler off. */
    public static function refuse(): void {
        wp_die( esc_html( self::message() ), '', array( 'back_link' => true ) );
    }

    /** admin_notices: on the Plugins screen only, for someone who may change the plugins. */
    public static function notice(): void {
        $screen = function_exists( 'get_current_screen' ) ? get_current_screen() : null;
        if ( ! $screen || $screen->id !== 'plugins' || ! current_user_can( 'activate_plugins' ) ) { return; }
        echo '<div class="notice notice-error"><p>' . esc_html( self::message() ) . '</p></div>';
    }
}
