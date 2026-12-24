# Copyright (C) Producer Pal contributors
# SPDX-License-Identifier: MIT

"""Producer Pal - a prototype Ableton Live remote script with an HTTP port."""

from .bridge import ProducerPalBridge


def create_instance(c_instance):
    """Live calls this once when the control surface is selected in Preferences."""
    return ProducerPalBridge(c_instance)
